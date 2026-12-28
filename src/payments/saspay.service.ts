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

    async cancelSession(sessionId: string): Promise<void> {
        await this.call('post', `/checkout-sessions/${encodeURIComponent(sessionId)}/cancel/`, {});
    }

    private async call(method: 'get' | 'post', path: string, body?: unknown): Promise<any> {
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
                    headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
                }),
            );
            // Réponse enveloppée { success, data, code }, ou objet nu comme dans la spécification.
            const payload: any = response.data;
            return payload && typeof payload === 'object' && 'success' in payload && 'data' in payload ? payload.data : payload;
        } catch (err: any) {
            // Ne jamais journaliser l'erreur entière : elle contient l'en-tête d'autorisation.
            const status = err?.response?.status;
            const detail = err?.response?.data ? JSON.stringify(err.response.data).slice(0, 500) : err?.message;
            this.logger.error(`SasPay ${method.toUpperCase()} ${path} : ${status ?? 'sans réponse'} ${detail}`);
            if (status === 401 || status === 403 || status === 429) {
                throw new ServiceUnavailableException('Le paiement en ligne est momentanément indisponible.');
            }
            throw new BadGatewayException('Le service de paiement ne répond pas correctement. Réessayez dans un instant.');
        }
    }
}
