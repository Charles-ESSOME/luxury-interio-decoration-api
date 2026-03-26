import {
    Controller, Post, Get, Body, Headers, Param, Query,
    BadRequestException, Logger
} from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { PayDunyaService } from './paydunya.service';
import { FlutterwaveService } from './flutterwave.service';
import type { FlutterwavePaymentInit } from './flutterwave.service';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { OrdersService } from '../orders/orders.service';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
    private readonly logger = new Logger(PaymentsController.name);

    private hasOrderId(v: any): v is { orderId: string } {
        return !!(v && typeof v === 'object' && typeof v.orderId === 'string' && v.orderId.length > 0);
    }

    constructor(
        private readonly paymentsService: PaymentsService,
        private readonly paydunyaService: PayDunyaService,
        private readonly flutterwaveService: FlutterwaveService,
        private readonly ordersService: OrdersService,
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
        const verification = await this.flutterwaveService.handleWebhook(signature, payload);
        if (this.hasOrderId(verification)) {
            await this.ordersService.confirmFlutterwavePayment(verification.orderId, {
                ...(verification as any),
                transactionId: payload?.data?.id?.toString?.() ?? undefined,
            });
        }
        return verification;
    }

    @Post('flutterwave/confirm')
    @ApiOperation({ summary: 'Confirm a Flutterwave payment for an order (verifies + marks order paid if successful)' })
    async confirmFlutterwave(@Body() data: { orderId: string; transactionId: string }) {
        const verification = await this.flutterwaveService.verifyTransaction(data.transactionId);
        const order = await this.ordersService.confirmFlutterwavePayment(data.orderId, {
            ...verification,
            transactionId: data.transactionId,
        });
        return { verification, order };
    }

    // ── Legacy endpoints DISABLED ─────────────────────────────────────────────
    // Stripe and PayDunya are no longer used. Only Flutterwave Mobile Money is active.

    // @Post('create-intent')
    // @ApiOperation({ summary: 'Create a Stripe payment intent (legacy)' })
    // async createIntent(@Body() data: { amount: number; currency?: string }) {
    //     return this.paymentsService.createPaymentIntent(data.amount, data.currency);
    // }

    // @Post('create-mobile-payment')
    // @ApiOperation({ summary: 'Create a PayDunya checkout invoice (legacy)' })
    // async createMobilePayment(@Body() data: { amount: number; description: string; orderId: string }) {
    //     return this.paydunyaService.createCheckout({
    //         totalAmount: data.amount,
    //         description: data.description,
    //         orderId: data.orderId,
    //         items: [],
    //     });
    // }

    // @Post('paydunya-callback')
    // @ApiOperation({ summary: 'PayDunya IPN callback (legacy)' })
    // async paydunyaCallback(@Body() data: any) {
    //     this.logger.log('PayDunya Callback received:', data);
    //     return { status: 'success' };
    // }
}
