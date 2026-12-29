import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, Logger, OnModuleDestroy, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrdersService } from '../orders/orders.service';
import { randomUUID } from 'crypto';
import { OrderDocument, OrderStatus, SaspayAttempt } from '../orders/schemas/order.schema';
import { SaspayRate, SaspayRefusedError, SaspayService, SaspaySessionStatus } from './saspay.service';
import { cameroonMobile, customerFee, DIRECT_NETWORKS, DirectNetwork, saspayCountryCode } from './saspay.util';

export type PaymentState = 'paid' | 'pending' | 'failed' | 'expired' | 'none';

export interface OrderPaymentStatus {
    orderId: string;
    status: PaymentState;
    amount: number;
    currency: 'XAF';
    reference?: string;
    /** Opérateur de la dernière demande envoyée sur le téléphone du client. */
    network?: string;
}

export interface DirectMethod {
    network: DirectNetwork;
    available: boolean;
    /** Frais ajoutés au total, en FCFA ; absent si SasPay ne les a pas communiqués. */
    fee?: number;
}

const SESSION_LIFETIME_MS = 24 * 3600 * 1000;
/** Au-delà, une session est forcément expirée : on ne la relit plus. */
const RECONCILE_WINDOW_MS = 2 * SESSION_LIFETIME_MS;
const RECONCILE_EVERY_MS = 2 * 60 * 1000;
const RECONCILE_BATCH = 30;
/** Un client qui recharge la page ne doit pas épuiser la limite de 300 appels par minute. */
const MIN_CHECK_INTERVAL_MS = 2500;
/** Pendant ce délai, une demande sans réponse empêche d'en envoyer une autre : le client pourrait valider les deux. */
const ATTEMPT_LOCK_MS = 2 * 60 * 1000;
/** Les demandes font sonner un téléphone : on en limite le nombre par numéro et par heure. */
const MAX_ATTEMPTS_PER_PHONE = 6;
const RATES_TTL_MS = 10 * 60 * 1000;

const isOpen = (attempt: SaspayAttempt): boolean => attempt.status === 'SENDING' || attempt.status === 'PENDING';

/**
 * Paiement des commandes avec SasPay : demande envoyée sur le téléphone du client, sans quitter
 * le site, ou page hébergée par SasPay (carte et autres moyens).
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
    private rates?: { at: number; list: SaspayRate[] };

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
        order = await this.refreshAttempts(order);
        if (order.isPaid) return { status: 'paid' };
        this.assertPayable(order);
        if (this.waitingAttempt(order)) {
            throw new ConflictException('Une demande de paiement attend déjà sur votre téléphone. Validez-la, ou patientez deux minutes.');
        }
        if (order.saspay?.status === 'PENDING') {
            return { status: 'pending', checkoutUrl: order.saspay.checkoutUrl };
        }

        const address = order.shippingAddress;
        const session = await this.saspay.createCheckoutSession({
            amount: order.totalAmount.toFixed(2),
            currency: 'XAF',
            description: this.describe(orderId),
            customer_email: address.email,
            customer_name: `${address.firstName} ${address.lastName}`.trim(),
            customer_phone: address.phone,
            country: saspayCountryCode(address.country),
            return_url: this.returnUrl(orderId),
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

    /** Envoie une demande de paiement sur le téléphone du client. */
    async payDirect(
        orderId: string,
        network: DirectNetwork,
        rawPhone: string,
    ): Promise<{ status: PaymentState; checkoutUrl?: string }> {
        const phone = cameroonMobile(rawPhone);
        if (!phone) throw new BadRequestException('Indiquez un numéro Mobile Money camerounais à 9 chiffres, commençant par 6.');

        let order = await this.orders.getForPayment(orderId);
        if (!order.isPaid) order = await this.refreshAttempts(order);
        if (!order.isPaid && order.saspay?.status === 'PENDING') order = await this.closeSession(order);
        if (order.isPaid) return { status: 'paid' };
        this.assertPayable(order);

        const waiting = this.waitingAttempt(order);
        if (waiting) return { status: 'pending', checkoutUrl: waiting.checkoutUrl };

        const hourAgo = new Date(Date.now() - 3600 * 1000);
        if ((await this.orders.countSaspayAttempts(phone, hourAgo)) >= MAX_ATTEMPTS_PER_PHONE) {
            throw new HttpException('Trop de demandes pour ce numéro. Réessayez plus tard ou choisissez un autre moyen.', HttpStatus.TOO_MANY_REQUESTS);
        }

        const key = randomUUID();
        const added = await this.orders.addSaspayAttempt(orderId, { key, network, phone }, new Date(Date.now() - ATTEMPT_LOCK_MS));
        // Double clic : l'autre requête a déjà envoyé la demande.
        if (!added) return { status: this.stateOf(await this.orders.getForPayment(orderId)) };

        const address = order.shippingAddress;
        try {
            const payment = await this.saspay.createDirectPayment({
                amount: order.totalAmount.toFixed(2),
                currency: 'XAF',
                country: 'CM',
                network,
                description: this.describe(orderId),
                customer: { email: address.email, first_name: address.firstName, last_name: address.lastName, phone },
                return_url: this.returnUrl(orderId),
                metadata: { order_id: orderId },
            }, key);
            // Même un statut final est relu : seule la vérification valide une commande.
            await this.orders.updateSaspayAttempt(orderId, key, {
                status: 'PENDING', paymentId: payment.id, checkoutUrl: payment.checkoutUrl,
            });
            return { status: 'pending', checkoutUrl: payment.checkoutUrl };
        } catch (err: any) {
            if (err instanceof SaspayRefusedError) {
                await this.orders.updateSaspayAttempt(orderId, key, { status: 'FAILED' });
                return { status: 'failed' };
            }
            if (err instanceof ServiceUnavailableException) {
                await this.orders.updateSaspayAttempt(orderId, key, { status: 'FAILED' });
                throw err;
            }
            // Réponse perdue : la demande est peut-être partie. Le webhook permettra de la retrouver.
            this.logger.error(`Commande ${orderId} : réponse de SasPay inconnue (${err?.message})`);
            return { status: 'pending' };
        }
    }

    /** Opérateurs proposés sur le site. Sans réponse de SasPay, ils restent proposés, sans les frais. */
    async getDirectMethods(amount: number): Promise<DirectMethod[]> {
        if (!this.rates || Date.now() - this.rates.at > RATES_TTL_MS) {
            try {
                this.rates = { at: Date.now(), list: await this.saspay.getRates('CM') };
            } catch (err: any) {
                this.logger.warn(`Tarifs SasPay indisponibles : ${err?.message}`);
            }
        }
        const rates = this.rates?.list ?? [];
        return DIRECT_NETWORKS.map((network) => {
            const rate = rates.find((r) => r.network === network);
            return { network, available: rate?.available ?? true, fee: rate ? customerFee(amount, rate.tiers) : undefined };
        });
    }

    async getStatus(orderId: string): Promise<OrderPaymentStatus> {
        let order = await this.orders.getForPayment(orderId);
        const isStale = (checkedAt?: Date) => Date.now() - (checkedAt?.getTime() ?? 0) > MIN_CHECK_INTERVAL_MS;
        if (!order.isPaid && order.saspayAttempts?.some((a) => isOpen(a) && isStale(a.checkedAt))) {
            order = await this.refreshAttempts(order);
        }
        if (!order.isPaid && order.saspay?.status === 'PENDING' && isStale(order.saspay.checkedAt)) {
            order = await this.refresh(order);
        }
        return {
            orderId,
            status: this.stateOf(order),
            amount: order.totalAmount,
            currency: 'XAF',
            reference: order.paymentRef,
            network: this.latestAttempt(order)?.network,
        };
    }

    /** Traite un webhook dont la signature a déjà été vérifiée. */
    async handleWebhook(payload: any): Promise<void> {
        if (!String(payload?.event || '').startsWith('transaction.')) return;
        const { id, network } = payload?.data ?? {};
        if (typeof id === 'string') {
            await this.adoptLostAttempt(payload).catch((err) => this.logger.warn(`Paiement ${id} non rapproché : ${err?.message}`));
        }
        await this.reconcileOpenSessions();
        if (typeof id === 'string' && typeof network === 'string') {
            await this.orders.setSaspayNetwork(id, network);
        }
    }

    /** Relit tous les paiements en attente. Un appel pendant une relecture en déclenche une seconde. */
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
                    for (const order of await this.orders.findOpenSaspayAttempts(since, RECONCILE_BATCH)) {
                        await this.refreshAttempts(order).catch((err) =>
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

    /** Relit les demandes envoyées au téléphone dont l'issue n'est pas connue. */
    private async refreshAttempts(order: OrderDocument): Promise<OrderDocument> {
        const orderId = order._id.toString();
        const alreadyPaid = order.isPaid;
        for (const attempt of (order.saspayAttempts ?? []).filter((a) => a.status === 'PENDING' && a.paymentId)) {
            const remote = await this.saspay.getPaymentStatus(attempt.paymentId!);
            if (remote.status === 'SUCCESS') {
                if (alreadyPaid) this.logger.warn(`Commande ${orderId} : second paiement reçu (${attempt.paymentId}), à rembourser`);
                order = await this.orders.markPaidWithAttempt(orderId, attempt, remote);
            } else {
                order = await this.orders.updateSaspayAttempt(orderId, attempt.key, {
                    status: ['FAILED', 'CANCELLED'].includes(remote.status) ? remote.status : 'PENDING',
                    debitedAmount: remote.debitedAmount,
                });
            }
        }
        return order;
    }

    /** Ferme la page SasPay ouverte plus tôt, pour que la commande ne puisse pas être payée deux fois. */
    private async closeSession(order: OrderDocument): Promise<OrderDocument> {
        const orderId = order._id.toString();
        order = await this.refresh(order);
        if (order.isPaid || order.saspay?.status !== 'PENDING') return order;
        if (order.saspay.transactionStatus === 'PENDING') {
            throw new ConflictException('Un paiement est déjà en cours sur la page SasPay. Attendez sa confirmation.');
        }
        await this.saspay.cancelSession(order.saspay.sessionId);
        return this.orders.updateSaspayStatus(orderId, order.saspay.sessionId, { status: 'CANCELLED' });
    }

    /** Rattache un paiement annoncé par webhook à la tentative dont SasPay n'avait pas pu nous répondre. */
    private async adoptLostAttempt(payload: any): Promise<void> {
        const { id, network, msisdn } = payload.data;
        const phone = cameroonMobile(typeof msisdn === 'string' ? msisdn : undefined);
        if (!phone || typeof network !== 'string' || (await this.orders.isSaspayPaymentKnown(id))) return;
        const remote = await this.saspay.getPaymentStatus(id);
        if (remote.requestedAmount === undefined) return;
        const since = new Date(Date.now() - RECONCILE_WINDOW_MS);
        const lost = await this.orders.findLostSaspayAttempt(phone, network, remote.requestedAmount, since);
        if (lost) await this.orders.updateSaspayAttempt(lost.order._id.toString(), lost.attempt.key, { status: 'PENDING', paymentId: id });
    }

    private waitingAttempt(order: OrderDocument): SaspayAttempt | undefined {
        return order.saspayAttempts?.find((a) => isOpen(a) && Date.now() - a.createdAt.getTime() < ATTEMPT_LOCK_MS);
    }

    private assertPayable(order: OrderDocument) {
        if (order.status !== OrderStatus.PENDING) throw new BadRequestException('Cette commande ne peut plus être payée.');
    }

    private describe(orderId: string): string {
        return `Commande LUNÉA #${orderId.slice(-6).toUpperCase()}`;
    }

    private returnUrl(orderId: string): string {
        const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:5300').replace(/\/+$/, '');
        return `${frontendUrl}/checkout/verify?order_id=${orderId}`;
    }

    /** Dernière demande envoyée au téléphone, sauf si la page SasPay a été ouverte depuis. */
    private latestAttempt(order: OrderDocument): SaspayAttempt | undefined {
        const attempt = order.saspayAttempts?.at(-1);
        const openedAt = order.saspay?.createdAt;
        return attempt && (!openedAt || attempt.createdAt >= openedAt) ? attempt : undefined;
    }

    private stateOf(order: OrderDocument): PaymentState {
        if (order.isPaid) return 'paid';
        const attempt = this.latestAttempt(order);
        if (attempt) return isOpen(attempt) ? 'pending' : 'failed';
        const session = order.saspay;
        if (!session?.sessionId) return 'none';
        if (session.status === 'EXPIRED' || session.status === 'CANCELLED') return 'expired';
        if (session.transactionStatus === 'FAILED' || session.transactionStatus === 'CANCELLED') return 'failed';
        return 'pending';
    }
}
