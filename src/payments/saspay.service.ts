import { BadGatewayException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

export interface SaspayCheckoutRequest {
    amount: string;
    currency: string;
    description: string;
    customer_email: string;
    customer_name: string;
    customer_phone?: string;
    country?: string;
    return_url: string;
    expires_at: string;
    metadata: Record<string, string>;
}

export interface SaspaySession {
    id: string;
    checkoutUrl: string;
}

export interface SaspaySessionStatus {
    /** PENDING, PAID, EXPIRED ou CANCELLED. */
    status: string;
    transactionId?: string;
    /** PENDING, SUCCESS, FAILED ou CANCELLED ; absent tant que le client n'a rien tenté. */
    transactionStatus?: string;
    transactionReference?: string;
}

export interface SaspayDirectRequest {
    amount: string;
    currency: string;
    country: string;
    network: string;
    description: string;
    customer: { email: string; first_name: string; last_name: string; phone: string };
    return_url: string;
    metadata: Record<string, string>;
}

export interface SaspayDirectPayment {
    id: string;
    status: string;
    /** Présente quand l'opérateur impose sa propre page : le client doit alors y être envoyé. */
    checkoutUrl?: string;
}

export interface SaspayPaymentStatus {
    status: string;
    reference?: string;
    requestedAmount?: number;
    /** Ce que le client débourse, frais compris. */
    debitedAmount?: number;
}

export interface SaspayFeeTier {
    min?: number;
    max?: number;
    percent: number;
    fixed: number;
    floor?: number;
    cap?: number;
    /** Vrai si les frais s'ajoutent au montant payé par le client. */
    addedToCustomer: boolean;
}

export interface SaspayRate {
    network: string;
    available: boolean;
    tiers: SaspayFeeTier[];
}

/** SasPay a refusé la demande : aucun paiement n'existe. */
export class SaspayRefusedError extends Error {}

const num = (value: unknown): number | undefined => {
    if (value === null || value === undefined || value === '') return undefined;
    const n = Number(value);
    return Number.isFinite(n) ? n : undefined;
};

/** Appels à l'API SasPay (https://docs.saspay.me). La clé ne quitte jamais le serveur. */
@Injectable()
export class SaspayService {
    private readonly logger = new Logger(SaspayService.name);

    constructor(
        private readonly config: ConfigService,
        private readonly http: HttpService,
    ) {}

    private get apiKey(): string {
        return (this.config.get<string>('SASPAY_API_KEY') || '').trim();
    }

    get isConfigured(): boolean {
        return this.apiKey.length > 0;
    }

    /**
     * C'est l'adresse, et non le préfixe de la clé, qui décide si l'argent est réel.
     * On la déduit donc de la clé, pour qu'une clé de test ne parte jamais en production.
     */
    private get baseUrl(): string {
        const override = this.config.get<string>('SASPAY_BASE_URL');
        if (override) return override.replace(/\/+$/, '');
        return this.apiKey.startsWith('sk_live_')
            ? 'https://api.saspay.me/api/v1'
            : 'https://sandbox-api.saspay.me/api/v1';
    }

    async createCheckoutSession(request: SaspayCheckoutRequest): Promise<SaspaySession> {
        const data = await this.call('post', '/checkout-sessions/', request);
        if (!data?.id || !data?.checkout_url) {
            this.logger.error('SasPay : session créée sans identifiant ou sans adresse de paiement');
            throw new BadGatewayException('Le service de paiement a renvoyé une réponse inattendue.');
        }
        return { id: data.id, checkoutUrl: data.checkout_url };
    }

    async getSessionStatus(sessionId: string): Promise<SaspaySessionStatus> {
        const data = await this.call('get', `/checkout-sessions/${encodeURIComponent(sessionId)}/status/`);
        return {
            status: String(data?.status || '').toUpperCase(),
            transactionId: data?.transaction_id || undefined,
            transactionStatus: data?.transaction_status ? String(data.transaction_status).toUpperCase() : undefined,
            transactionReference: data?.transaction_reference || undefined,
        };
    }

    /**
     * Envoie une demande de paiement sur le téléphone du client.
     *
     * `idempotencyKey` identifie la tentative : la renvoyer après une coupure ne débite pas deux fois.
     * Lève SaspayRefusedError ou ServiceUnavailableException si aucun paiement n'a été créé ; toute autre erreur laisse le sort du paiement inconnu.
     */
    async createDirectPayment(request: SaspayDirectRequest, idempotencyKey: string): Promise<SaspayDirectPayment> {
        const send = () => this.request('post', '/payments/softpay/', request, { 'Idempotency-Key': idempotencyKey });
        let data: any;
        try {
            data = await send().catch((err) => {
                if (this.isRefusal(err) || err instanceof ServiceUnavailableException) throw err;
                return send();
            });
        } catch (err: any) {
            if ([401, 403, 429].includes(err?.response?.status)) {
                throw new ServiceUnavailableException('Le paiement en ligne est momentanément indisponible.');
            }
            if (this.isRefusal(err)) throw new SaspayRefusedError(err?.message);
            throw err;
        }
        if (!data?.id) throw new BadGatewayException('Le service de paiement a renvoyé une réponse inattendue.');
        return { id: data.id, status: String(data.status || 'PENDING').toUpperCase(), checkoutUrl: data.checkout_url || undefined };
    }

    async getPaymentStatus(paymentId: string): Promise<SaspayPaymentStatus> {
        const data = await this.call('get', `/payments/${encodeURIComponent(paymentId)}/verify/`);
        return {
            status: String(data?.status || '').toUpperCase(),
            reference: data?.reference || undefined,
            requestedAmount: num(data?.requested_amount),
            debitedAmount: num(data?.debited_amount),
        };
    }

    /** Tarifs d'encaissement du compte pour un pays. */
    async getRates(country: string): Promise<SaspayRate[]> {
        const data = await this.call('get', '/pricing/my-rates/');
        const rows: any[] = Array.isArray(data) ? data : (data?.results ?? []);
        return rows
            .filter((row) => row?.country_code === country && row?.network_code)
            .map((row) => ({
                network: row.network_code,
                available: row.payin?.available !== false,
                tiers: (row.payin?.tiers ?? []).map((t: any) => ({
                    min: num(t.min_amount), max: num(t.max_amount), percent: num(t.percent) ?? 0, fixed: num(t.fixed) ?? 0,
                    floor: num(t.floor_amount), cap: num(t.cap_amount), addedToCustomer: t.fee_charge_mode === 'ADD_ON',
                })),
            }));
    }

    async cancelSession(sessionId: string): Promise<void> {
        await this.call('post', `/checkout-sessions/${encodeURIComponent(sessionId)}/cancel/`, {});
    }

    private isRefusal(err: any): boolean {
        const status = err?.response?.status;
        // 409 : la même tentative est encore en cours de traitement, donc peut-être déjà débitée.
        return typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 409;
    }

    private async request(method: 'get' | 'post', path: string, body?: unknown, headers: Record<string, string> = {}): Promise<any> {
        if (!this.isConfigured) {
            this.logger.error('SASPAY_API_KEY absente : aucun paiement possible');
            throw new ServiceUnavailableException('Le paiement en ligne est momentanément indisponible.');
        }
        try {
            const response = await firstValueFrom(
                this.http.request({
                    method,
                    url: `${this.baseUrl}${path}`,
                    data: body,
                    timeout: 20000,
                    headers: { ...headers, Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
                }),
            );
            // Réponse enveloppée { success, data, code }, ou objet nu comme dans la spécification.
            const payload: any = response.data;
            return payload && typeof payload === 'object' && 'success' in payload && 'data' in payload ? payload.data : payload;
        } catch (err: any) {
            // Ne jamais journaliser l'erreur entière : elle contient l'en-tête d'autorisation.
            const detail = err?.response?.data ? JSON.stringify(err.response.data).slice(0, 500) : err?.message;
            this.logger.error(`SasPay ${method.toUpperCase()} ${path} : ${err?.response?.status ?? 'sans réponse'} ${detail}`);
            throw err;
        }
    }

    private async call(method: 'get' | 'post', path: string, body?: unknown): Promise<any> {
        try {
            return await this.request(method, path, body);
        } catch (err: any) {
            if (err instanceof ServiceUnavailableException) throw err;
            if ([401, 403, 429].includes(err?.response?.status)) {
                throw new ServiceUnavailableException('Le paiement en ligne est momentanément indisponible.');
            }
            throw new BadGatewayException('Le service de paiement ne répond pas correctement. Réessayez dans un instant.');
        }
    }
}
