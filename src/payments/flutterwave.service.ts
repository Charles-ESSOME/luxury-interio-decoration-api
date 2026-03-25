import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

export interface FlutterwavePaymentInit {
    orderId: string;
    amount: number;
    currency?: string;
    customerEmail: string;
    customerName: string;
    customerPhone: string;
    paymentMethod: string; // 'om_momo' | 'card' | 'paypal'
    momoProvider?: string; // 'orange' | 'mtn'
    description?: string;
}

export interface FlutterwavePaymentResponse {
    status: string;
    message: string;
    data: {
        link: string;
        tx_ref: string;
    };
}

@Injectable()
export class FlutterwaveService {
    private readonly logger = new Logger(FlutterwaveService.name);
    private readonly baseUrl = 'https://api.flutterwave.com/v3';

    constructor(
        private configService: ConfigService,
        private httpService: HttpService,
    ) {}

    private get headers() {
        return {
            Authorization: `Bearer ${this.configService.get<string>('FLUTTERWAVE_SECRET_KEY')}`,
            'Content-Type': 'application/json',
        };
    }

    /**
     * Initialize a payment via Flutterwave Standard Checkout.
     * Redirects the user to Flutterwave's hosted payment page.
     */
    async initializePayment(data: FlutterwavePaymentInit) {
        const txRef = `DL-${data.orderId}-${uuidv4().slice(0, 8)}`;
        const redirectUrl = this.configService.get<string>(
            'FLUTTERWAVE_REDIRECT_URL',
            'http://localhost:5300/checkout/verify',
        );

        // Map internal payment method to Flutterwave payment_options
        let paymentOptions = 'card';
        if (data.paymentMethod === 'om_momo') {
            paymentOptions = 'mobilemoneycm';
        } else if (data.paymentMethod === 'paypal') {
            paymentOptions = 'paypal';
        } else {
            paymentOptions = 'card';
        }

        const payload = {
            tx_ref: txRef,
            amount: data.amount,
            currency: data.currency || 'XAF',
            redirect_url: redirectUrl,
            payment_options: paymentOptions,
            meta: {
                order_id: data.orderId,
                momo_provider: data.momoProvider || null,
            },
            customer: {
                email: data.customerEmail,
                name: data.customerName,
                phonenumber: data.customerPhone,
            },
            customizations: {
                title: 'Dread Locks by CM²',
                description: data.description || 'Paiement de votre commande',
                logo: 'https://dreadlocksbycm2.com/assets/logo.png',
            },
        };

        try {
            const response = await firstValueFrom(
                this.httpService.post(`${this.baseUrl}/payments`, payload, {
                    headers: this.headers,
                }),
            );

            if (response.data.status === 'success') {
                return {
                    status: 'success',
                    paymentLink: response.data.data.link,
                    txRef,
                };
            } else {
                this.logger.error(`Flutterwave Error: ${response.data.message}`);
                throw new Error(response.data.message);
            }
        } catch (error) {
            this.logger.error(`Flutterwave Request Failed: ${error.message}`);
            throw error;
        }
    }

    /**
     * Verify a transaction by its transaction ID.
     */
    async verifyTransaction(transactionId: string) {
        try {
            const response = await firstValueFrom(
                this.httpService.get(
                    `${this.baseUrl}/transactions/${transactionId}/verify`,
                    { headers: this.headers },
                ),
            );

            const txData = response.data.data;
            return {
                status: txData.status, // 'successful' | 'failed' | 'pending'
                txRef: txData.tx_ref,
                amount: txData.amount,
                currency: txData.currency,
                paymentType: txData.payment_type,
                orderId: txData.meta?.order_id,
                customerEmail: txData.customer?.email,
            };
        } catch (error) {
            this.logger.error(`Flutterwave Verification Failed: ${error.message}`);
            throw error;
        }
    }

    /**
     * Handle the webhook notification from Flutterwave.
     * Validates the signature and returns the transaction details.
     */
    async handleWebhook(signature: string, payload: any) {
        const secretHash = this.configService.get<string>('FLUTTERWAVE_ENCRYPTION_KEY');

        if (signature !== secretHash) {
            this.logger.warn('Invalid Flutterwave webhook signature');
            throw new Error('Invalid webhook signature');
        }

        // Verify the transaction
        if (payload.event === 'charge.completed' && payload.data?.id) {
            return this.verifyTransaction(payload.data.id.toString());
        }

        return { status: 'ignored', event: payload.event };
    }
}
