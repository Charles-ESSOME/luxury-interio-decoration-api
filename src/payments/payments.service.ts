import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { MailsService } from '../mails/mails.service';

@Injectable()
export class PaymentsService {
    private stripe: Stripe;
    private readonly logger = new Logger(PaymentsService.name);

    constructor(
        private configService: ConfigService,
        private mailsService: MailsService
    ) {
        const apiKey = this.configService.get<string>('STRIPE_SECRET_KEY');
        if (apiKey) {
            this.stripe = new Stripe(apiKey, {
                apiVersion: '2025-01-27' as any, // Fixed version or use as any for compatibility
            });
        } else {
            this.logger.warn('STRIPE_SECRET_KEY is not defined in environment variables');
        }
    }

    async createPaymentIntent(amount: number, currency: string = 'eur') {
        if (!this.stripe) {
            throw new Error('Stripe is not configured (missing STRIPE_SECRET_KEY)');
        }
        try {
            const paymentIntent = await this.stripe.paymentIntents.create({
                amount: Math.round(amount * 100), // amount in cents
                currency,
                automatic_payment_methods: {
                    enabled: true,
                },
            });

            return {
                clientSecret: paymentIntent.client_secret,
                id: paymentIntent.id,
            };
        } catch (error) {
            this.logger.error(`Error creating payment intent: ${error.message}`);
            throw error;
        }
    }

    async handleWebhook(signature: string, payload: Buffer) {
        const endpointSecret = this.configService.get<string>('STRIPE_WEBHOOK_SECRET');
        let event: Stripe.Event;

        if (!endpointSecret) {
            this.logger.error('STRIPE_WEBHOOK_SECRET is not defined in environment variables');
            throw new Error('STRIPE_WEBHOOK_SECRET is not defined');
        }

        try {
            event = this.stripe.webhooks.constructEvent(
                payload,
                signature,
                endpointSecret,
            );
        } catch (err) {
            this.logger.error(`Webhook signature verification failed: ${err.message}`);
            throw err;
        }

        // Handle the event
        switch (event.type) {
            case 'payment_intent.succeeded':
                const paymentIntent = event.data.object as Stripe.PaymentIntent;
                this.logger.log(`PaymentIntent for ${paymentIntent.amount} was successful!`);

                // Send confirmation email
                const customerEmail = paymentIntent.receipt_email || paymentIntent.metadata['customerEmail'];
                if (customerEmail) {
                    this.mailsService.sendOrderConfirmation(
                        customerEmail,
                        paymentIntent.metadata['customerName'] || 'Client',
                        paymentIntent.id,
                        paymentIntent.amount / 100
                    );
                }
                break;
            default:
                this.logger.log(`Unhandled event type ${event.type}`);
        }

        return { received: true };
    }
}
