import { BadRequestException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrdersService } from '../orders/orders.service';
import { OrderDocument, OrderStatus } from '../orders/schemas/order.schema';
import { SaspayService, SaspaySessionStatus } from './saspay.service';
import { saspayCountryCode } from './saspay.util';

export type PaymentState = 'paid' | 'pending' | 'failed' | 'expired' | 'none';

export interface OrderPaymentStatus {
    orderId: string;
    status: PaymentState;
    amount: number;
    currency: 'XAF';
    reference?: string;
}

const SESSION_LIFETIME_MS = 24 * 3600 * 1000;
/** Au-delà, une session est forcément expirée : on ne la relit plus. */
const RECONCILE_WINDOW_MS = 2 * SESSION_LIFETIME_MS;
const RECONCILE_EVERY_MS = 2 * 60 * 1000;
const RECONCILE_BATCH = 30;
/** Un client qui recharge la page ne doit pas épuiser la limite de 300 appels par minute. */
const MIN_CHECK_INTERVAL_MS = 2500;

/**
 * Paiement des commandes sur la page hébergée SasPay.
 *
 * Seul l'état relu auprès de SasPay valide une commande : ni le retour du client sur le
 * site, ni le contenu d'un webhook ne suffisent. Les webhooks ne portent pas l'identifiant
 * de la session ; ils déclenchent donc une relecture des sessions encore ouvertes, que
 * refait aussi une tâche régulière si un webhook se perd.
 */
@Injectable()
export class OrderPaymentsService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(OrderPaymentsService.name);
    private timer?: NodeJS.Timeout;
    private running?: Promise<void>;
    private rerun = false;

    constructor(
        private readonly saspay: SaspayService,
        private readonly orders: OrdersService,
        private readonly config: ConfigService,
    ) {}

    onModuleInit() {
        if (!this.saspay.isConfigured) {
            this.logger.warn('SASPAY_API_KEY absente : le paiement en ligne est désactivé');
            return;
        }
        this.timer = setInterval(() => void this.reconcileOpenSessions(), RECONCILE_EVERY_MS);
        this.timer.unref();
    }

    onModuleDestroy() {
        if (this.timer) clearInterval(this.timer);
    }

    /** Ouvre la page de paiement d'une commande, ou rend celle déjà ouverte. */
    async startCheckout(orderId: string): Promise<{ checkoutUrl?: string; status: PaymentState }> {
        let order = await this.orders.getForPayment(orderId);
        if (order.saspay?.sessionId && !order.isPaid) {
            // Une session précédente a pu être payée ou expirer entre-temps.
            order = await this.refresh(order);
        }
        if (order.isPaid) return { status: 'paid' };
        if (order.status !== OrderStatus.PENDING) {
            throw new BadRequestException('Cette commande ne peut plus être payée.');
        }
        if (order.saspay?.status === 'PENDING') {
            return { status: 'pending', checkoutUrl: order.saspay.checkoutUrl };
        }

        const address = order.shippingAddress;
        const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:5300').replace(/\/+$/, '');
        const session = await this.saspay.createCheckoutSession({
            amount: order.totalAmount.toFixed(2),
            currency: 'XAF',
            description: `Commande LUNÉA #${orderId.slice(-6).toUpperCase()}`,
            customer_email: address.email,
            customer_name: `${address.firstName} ${address.lastName}`.trim(),
            customer_phone: address.phone,
            country: saspayCountryCode(address.country),
            return_url: `${frontendUrl}/checkout/verify?order_id=${orderId}`,
            expires_at: new Date(Date.now() + SESSION_LIFETIME_MS).toISOString(),
            metadata: { order_id: orderId },
        });

        const saved = await this.orders.attachSaspaySession(orderId, order.saspay?.sessionId, session);
        if (saved) return { status: 'pending', checkoutUrl: session.checkoutUrl };

        // Double clic : une autre requête a déjà ouvert une session. On n'en garde qu'une seule payable.
        await this.saspay.cancelSession(session.id).catch(() => undefined);
        const current = await this.orders.getForPayment(orderId);
        return { status: this.stateOf(current), checkoutUrl: current.saspay?.checkoutUrl };
    }

    async getStatus(orderId: string): Promise<OrderPaymentStatus> {
        let order = await this.orders.getForPayment(orderId);
        const checkedAt = order.saspay?.checkedAt?.getTime() ?? 0;
        if (!order.isPaid && order.saspay?.status === 'PENDING' && Date.now() - checkedAt > MIN_CHECK_INTERVAL_MS) {
            order = await this.refresh(order);
        }
        return {
            orderId,
            status: this.stateOf(order),
            amount: order.totalAmount,
            currency: 'XAF',
            reference: order.paymentRef,
        };
    }

    /** Traite un webhook dont la signature a déjà été vérifiée. */
    async handleWebhook(payload: any): Promise<void> {
        if (!String(payload?.event || '').startsWith('transaction.')) return;
        await this.reconcileOpenSessions();
        const { id, network } = payload?.data ?? {};
        if (typeof id === 'string' && typeof network === 'string') {
            await this.orders.setSaspayNetwork(id, network);
        }
    }

    /** Relit toutes les sessions ouvertes. Un appel pendant une relecture en déclenche une seconde. */
    reconcileOpenSessions(): Promise<void> {
        if (this.running) {
            this.rerun = true;
            return this.running;
        }
        this.running = (async () => {
            try {
                do {
                    this.rerun = false;
                    const since = new Date(Date.now() - RECONCILE_WINDOW_MS);
                    for (const order of await this.orders.findOpenSaspayOrders(since, RECONCILE_BATCH)) {
                        await this.refresh(order).catch((err) =>
                            this.logger.warn(`Commande ${order._id} non vérifiée : ${err?.message}`),
                        );
                    }
                } while (this.rerun);
            } catch (err: any) {
                this.logger.error(`Vérification des paiements interrompue : ${err?.message}`);
            } finally {
                this.running = undefined;
            }
        })();
        return this.running;
    }

    private async refresh(order: OrderDocument): Promise<OrderDocument> {
        const orderId = order._id.toString();
        const sessionId = order.saspay!.sessionId;
        const remote: SaspaySessionStatus = await this.saspay.getSessionStatus(sessionId);
        if (remote.transactionStatus === 'SUCCESS') {
            return this.orders.markPaidWithSaspay(orderId, sessionId, remote);
        }
        if (remote.status === 'PAID') {
            this.logger.warn(`Commande ${orderId} : session PAID mais transaction ${remote.transactionStatus ?? 'absente'}`);
        }
        return this.orders.updateSaspayStatus(orderId, sessionId, remote);
    }

    private stateOf(order: OrderDocument): PaymentState {
        if (order.isPaid) return 'paid';
        const session = order.saspay;
        if (!session?.sessionId) return 'none';
        if (session.status === 'EXPIRED' || session.status === 'CANCELLED') return 'expired';
        if (session.transactionStatus === 'FAILED' || session.transactionStatus === 'CANCELLED') return 'failed';
        return 'pending';
    }
}
