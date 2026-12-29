import {
    Controller, Post, Get, Body, Headers, HttpCode, Param, Query, Req, UnauthorizedException,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import type { Request } from 'express';
import { OrderPaymentsService } from './order-payments.service';
import { isSaspaySignatureValid } from './saspay.util';
import { DirectPaymentDto } from './dto/direct-payment.dto';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
    constructor(
        private readonly orderPayments: OrderPaymentsService,
        private readonly config: ConfigService,
    ) {}

    @Post('saspay/orders/:orderId/checkout')
    @HttpCode(200)
    @ApiOperation({ summary: 'Ouvre la page de paiement SasPay d\'une commande' })
    startCheckout(@Param('orderId') orderId: string) {
        return this.orderPayments.startCheckout(orderId);
    }

    @Get('saspay/methods')
    @ApiOperation({ summary: 'Opérateurs utilisables sans quitter le site, avec leurs frais pour un montant' })
    getMethods(@Query('amount') amount?: string) {
        return this.orderPayments.getDirectMethods(Number(amount) || 0);
    }

    @Post('saspay/orders/:orderId/pay')
    @HttpCode(200)
    @ApiOperation({ summary: 'Envoie une demande de paiement Mobile Money sur le téléphone du client' })
    payDirect(@Param('orderId') orderId: string, @Body() dto: DirectPaymentDto) {
        return this.orderPayments.payDirect(orderId, dto.network, dto.phone);
    }

    @Get('saspay/orders/:orderId/status')
    @ApiOperation({ summary: 'État du paiement d\'une commande, relu auprès de SasPay' })
    getStatus(@Param('orderId') orderId: string) {
        return this.orderPayments.getStatus(orderId);
    }

    @Post('saspay/webhook')
    @HttpCode(200)
    @ApiOperation({ summary: 'Notifications SasPay (signées)' })
    webhook(
        @Req() req: RawBodyRequest<Request>,
        @Headers('x-webhook-signature') signature: string,
        @Headers('x-webhook-timestamp') timestamp: string,
        @Body() payload: any,
    ) {
        const secret = this.config.get<string>('SASPAY_WEBHOOK_SECRET')?.trim();
        if (!isSaspaySignatureValid(req.rawBody, signature, timestamp, secret)) {
            throw new UnauthorizedException('Signature invalide');
        }
        // SasPay attend une réponse rapide : la vérification se poursuit après.
        void this.orderPayments.handleWebhook(payload);
        return { received: true };
    }
}
