import {
    Controller, Post, Get, Body, Headers, HttpCode, Logger, Param, Query, Req, UnauthorizedException,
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
    private readonly logger = new Logger(PaymentsController.name);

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

    @Get('saspay/webhook')
    @ApiOperation({ summary: 'Confirme à SasPay que l\'adresse des notifications existe' })
    webhookPing() {
        return { ok: true };
    }

    /**
     * SasPay appelle cette adresse avant d'accepter de l'enregistrer, donc avant que nous ayons
     * son secret : un appel non vérifiable reçoit 200, mais il est ignoré. Une notification de
     * paiement mal signée reçoit 401, pour qu'un mauvais secret se voie dans le journal SasPay.
     */
    @Post('saspay/webhook')
    @HttpCode(200)
    @ApiOperation({ summary: 'Notifications SasPay (seules celles qui sont signées sont traitées)' })
    webhook(
        @Req() req: RawBodyRequest<Request>,
        @Headers('x-webhook-signature') signature: string,
        @Headers('x-webhook-timestamp') timestamp: string,
        @Body() payload: any,
    ) {
        const secret = this.config.get<string>('SASPAY_WEBHOOK_SECRET')?.trim();
        if (!isSaspaySignatureValid(req.rawBody, signature, timestamp, secret)) {
            const event = String(payload?.event ?? '').slice(0, 40);
            this.logger.warn(`Webhook ignoré : event=${JSON.stringify(event)}, signature ${signature ? 'invalide' : 'absente'}`);
            if (signature && event.startsWith('transaction.')) throw new UnauthorizedException('Signature invalide');
            return { received: false };
        }
        // SasPay attend une réponse rapide : la vérification se poursuit après.
        void this.orderPayments.handleWebhook(payload);
        return { received: true };
    }
}
