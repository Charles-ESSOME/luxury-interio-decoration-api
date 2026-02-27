import { Controller, Post, Body, Headers, Req, BadRequestException } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { PayDunyaService } from './paydunya.service';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
    constructor(
        private readonly paymentsService: PaymentsService,
        private readonly paydunyaService: PayDunyaService
    ) { }

    @Post('create-intent')
    @ApiOperation({ summary: 'Create a Stripe payment intent' })
    async createIntent(@Body() data: { amount: number; currency?: string }) {
        return this.paymentsService.createPaymentIntent(data.amount, data.currency);
    }

    @Post('create-mobile-payment')
    @ApiOperation({ summary: 'Create a PayDunya checkout invoice' })
    async createMobilePayment(@Body() data: { amount: number; description: string; orderId: string }) {
        return this.paydunyaService.createCheckout({
            totalAmount: data.amount,
            description: data.description,
            orderId: data.orderId,
            items: [] // Placeholder
        });
    }

    @Post('webhook')
    @ApiOperation({ summary: 'Stripe webhook endpoint' })
    async webhook(
        @Headers('stripe-signature') signature: string,
        @Req() req: RawBodyRequest<Request>,
    ) {
        if (!signature) {
            throw new BadRequestException('Missing stripe-signature header');
        }

        const payload = req.rawBody;
        if (!payload) {
            throw new BadRequestException('Empty payload');
        }

        return this.paymentsService.handleWebhook(signature, payload);
    }

    @Post('paydunya-callback')
    @ApiOperation({ summary: 'PayDunya IPN callback' })
    async paydunyaCallback(@Body() data: any) {
        console.log('PayDunya Callback received:', data);
        return { status: 'success' };
    }
}
