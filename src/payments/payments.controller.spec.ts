import { createHmac } from 'crypto';
import { UnauthorizedException } from '@nestjs/common';
import { PaymentsController } from './payments.controller';

describe('PaymentsController, webhook SasPay', () => {
    const handleWebhook = jest.fn();
    const controller = new PaymentsController({ handleWebhook } as any, { get: () => 'secret' } as any);
    const now = () => String(Math.floor(Date.now() / 1000));
    const send = (payload: any, signature?: string, timestamp = now()) =>
        controller.webhook({ rawBody: Buffer.from(JSON.stringify(payload) ?? '') } as any, signature as any, timestamp, payload);
    const sign = (payload: any, secret: string, timestamp: string) =>
        createHmac('sha256', secret).update(`${timestamp}.${JSON.stringify(payload)}`).digest('hex');
    const success = { event: 'transaction.success', data: { id: 'p1' } };

    beforeEach(() => {
        handleWebhook.mockReset();
        jest.spyOn((controller as any).logger, 'warn').mockImplementation(() => undefined);
    });

    it('traite une notification bien signée', () => {
        const t = now();
        expect(send(success, sign(success, 'secret', t), t)).toEqual({ received: true });
        expect(handleWebhook).toHaveBeenCalledWith(success);
    });

    it("répond à l'essai de SasPay lors de l'enregistrement, sans rien traiter", () => {
        const test = { event: 'webhook.test', data: {} };
        const t = now();
        expect(controller.webhookPing()).toEqual({ ok: true });
        expect(send(undefined)).toEqual({ received: false });
        expect(send({})).toEqual({ received: false });
        expect(send(test)).toEqual({ received: false });
        expect(send(test, sign(test, 'nouveau-secret', t), t)).toEqual({ received: false });
        expect(handleWebhook).not.toHaveBeenCalled();
    });

    it('ne traite jamais une notification de paiement non vérifiée', () => {
        const t = now();
        expect(send(success)).toEqual({ received: false });
        expect(() => send(success, sign(success, 'autre', t), t)).toThrow(UnauthorizedException);
        expect(handleWebhook).not.toHaveBeenCalled();
    });
});
