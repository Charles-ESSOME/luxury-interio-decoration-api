import {
    Controller, Post, Get, Body, Headers, Param, Query,
    BadRequestException, Logger
} from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { PayDunyaService } from './paydunya.service';
import { FlutterwaveService } from './flutterwave.service';
import type { FlutterwavePaymentInit } from './flutterwave.service';
import { ApiTags, ApiOperation } from '@nestjs/swagger';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
    private readonly logger = new Logger(PaymentsController.name);

    constructor(
        private readonly paymentsService: PaymentsService,
        private readonly paydunyaService: PayDunyaService,
        private readonly flutterwaveService: FlutterwaveService,
    ) {}

    // ── Flutterwave ─────────────────────────────────────────────────────────────

    @Post('flutterwave/initialize')
    @ApiOperation({ summary: 'Initialize a Flutterwave payment (Standard Checkout)' })
    async initializeFlutterwave(@Body() data: FlutterwavePaymentInit) {
        return this.flutterwaveService.initializePayment(data);
    }

    @Get('flutterwave/verify/:transactionId')
    @ApiOperation({ summary: 'Verify a Flutterwave transaction' })
    async verifyFlutterwave(@Param('transactionId') transactionId: string) {
        return this.flutterwaveService.verifyTransaction(transactionId);
    }

    @Post('flutterwave/webhook')
    @ApiOperation({ summary: 'Flutterwave webhook (IPN)' })
    async flutterwaveWebhook(
        @Headers('verif-hash') signature: string,
        @Body() payload: any,
    ) {
        if (!signature) {
            throw new BadRequestException('Missing verif-hash header');
        }
        return this.flutterwaveService.handleWebhook(signature, payload);
    }

    // ── Legacy endpoints (kept for backward compatibility) ───────────────────────

    @Post('create-intent')
    @ApiOperation({ summary: 'Create a Stripe payment intent (legacy)' })
    async createIntent(@Body() data: { amount: number; currency?: string }) {
        return this.paymentsService.createPaymentIntent(data.amount, data.currency);
    }

    @Post('create-mobile-payment')
    @ApiOperation({ summary: 'Create a PayDunya checkout invoice (legacy)' })
    async createMobilePayment(@Body() data: { amount: number; description: string; orderId: string }) {
        return this.paydunyaService.createCheckout({
            totalAmount: data.amount,
            description: data.description,
            orderId: data.orderId,
            items: [],
        });
    }

    @Post('paydunya-callback')
    @ApiOperation({ summary: 'PayDunya IPN callback (legacy)' })
    async paydunyaCallback(@Body() data: any) {
        this.logger.log('PayDunya Callback received:', data);
        return { status: 'success' };
    }
}
