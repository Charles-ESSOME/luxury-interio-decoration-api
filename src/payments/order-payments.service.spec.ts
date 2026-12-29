import { BadRequestException, ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { SaspayRefusedError } from './saspay.service';
import { OrderPaymentsService } from './order-payments.service';

const ORDER_ID = '64b000000000000000000001';

/** Commande en mémoire et SasPay simulé : `remote` est l'état que SasPay rendrait. */
function setup(orderOverrides: any = {}) {
    const order: any = {
        _id: ORDER_ID, totalAmount: 42000, isPaid: false, status: 'pending',
        shippingAddress: { firstName: 'Awa', lastName: 'Ngo', email: 'awa@example.com', phone: '699000000', country: 'Cameroon' },
        saspayAttempts: [],
        ...orderOverrides,
    };
    const remote: any = { status: 'PENDING' };
    const payment: any = { status: 'PENDING', requestedAmount: 42000 };
    const saspay = {
        isConfigured: true,
        createCheckoutSession: jest.fn(async (_request: any) => ({ id: 's-new', checkoutUrl: 'https://pay/s-new' })),
        getSessionStatus: jest.fn(async (_id: string) => ({ ...remote })),
        cancelSession: jest.fn(async (_id: string) => undefined),
        createDirectPayment: jest.fn(async (_request: any, _key: string): Promise<any> => ({ id: 'p-1', status: 'PENDING' })),
        getPaymentStatus: jest.fn(async (_id: string) => ({ ...payment })),
    };
    const orders = {
        getForPayment: jest.fn(async () => order),
        attachSaspaySession: jest.fn(async (_id: string, _previous: any, s: any) => {
            order.saspay = { sessionId: s.id, checkoutUrl: s.checkoutUrl, status: 'PENDING', checkedAt: new Date() };
            return true;
        }),
        updateSaspayStatus: jest.fn(async (_id: string, _s: string, r: any) => {
            Object.assign(order.saspay, { status: ['EXPIRED', 'CANCELLED'].includes(r.status) ? r.status : 'PENDING', transactionStatus: r.transactionStatus });
            return order;
        }),
        markPaidWithSaspay: jest.fn(async (_id: string, _s: string, r: any) => {
            Object.assign(order, { isPaid: true, paymentRef: r.transactionReference });
            return order;
        }),
        addSaspayAttempt: jest.fn(async (_id: string, a: any) => {
            order.saspayAttempts.push({ ...a, status: 'SENDING', createdAt: new Date() });
            return true;
        }),
        updateSaspayAttempt: jest.fn(async (_id: string, key: string, changes: any) => {
            Object.assign(order.saspayAttempts.find((a: any) => a.key === key), changes);
            return order;
        }),
        markPaidWithAttempt: jest.fn(async (_id: string, attempt: any, r: any) => {
            attempt.status = 'SUCCESS';
            Object.assign(order, { isPaid: true, paymentRef: r.reference });
            return order;
        }),
        countSaspayAttempts: jest.fn(async () => 0),
        findOpenSaspayAttempts: jest.fn(async () => (order.saspayAttempts.some((a: any) => a.status === 'PENDING') ? [order] : [])),
        isSaspayPaymentKnown: jest.fn(async () => false),
        findLostSaspayAttempt: jest.fn(async () => ({ order, attempt: order.saspayAttempts[0] })),
        findOpenSaspayOrders: jest.fn(async () => (order.saspay && !order.isPaid ? [order] : [])),
        setSaspayNetwork: jest.fn(async () => undefined),
    };
    const config = { get: (_k: string, d?: string) => d };
    const service = new OrderPaymentsService(saspay as any, orders as any, config as any);
    return { service, order, remote, payment, saspay, orders };
}

const openSession = { sessionId: 's-old', checkoutUrl: 'https://pay/s-old', status: 'PENDING' };

describe('OrderPaymentsService', () => {
    it('demande à SasPay le montant de la commande, en chaîne décimale', async () => {
        const { service, saspay } = setup();
        expect(await service.startCheckout(ORDER_ID)).toEqual({ status: 'pending', checkoutUrl: 'https://pay/s-new' });
        expect(saspay.createCheckoutSession.mock.calls[0][0]).toMatchObject({
            amount: '42000.00', currency: 'XAF', country: 'CM', customer_name: 'Awa Ngo',
            return_url: `http://localhost:5300/checkout/verify?order_id=${ORDER_ID}`,
        });
    });

    it('réutilise la page déjà ouverte au lieu d\'en créer une seconde', async () => {
        const { service, saspay } = setup({ saspay: { ...openSession } });
        expect((await service.startCheckout(ORDER_ID)).checkoutUrl).toBe('https://pay/s-old');
        expect(saspay.createCheckoutSession).not.toHaveBeenCalled();
    });

    it('ouvre une nouvelle page quand la précédente a expiré', async () => {
        const { service, remote } = setup({ saspay: { ...openSession } });
        remote.status = 'EXPIRED';
        expect((await service.startCheckout(ORDER_ID)).checkoutUrl).toBe('https://pay/s-new');
    });

    it('ne fait pas payer deux fois une commande réglée entre-temps', async () => {
        const { service, remote, saspay } = setup({ saspay: { ...openSession } });
        Object.assign(remote, { status: 'PAID', transactionStatus: 'SUCCESS' });
        expect(await service.startCheckout(ORDER_ID)).toEqual({ status: 'paid' });
        expect(saspay.createCheckoutSession).not.toHaveBeenCalled();
    });

    it('refuse de faire payer une commande annulée', async () => {
        const { service } = setup({ status: 'cancelled' });
        await expect(service.startCheckout(ORDER_ID)).rejects.toThrow(BadRequestException);
    });

    it('annule sa session quand une autre requête en a ouvert une au même moment', async () => {
        const { service, order, orders, saspay } = setup();
        orders.attachSaspaySession.mockImplementationOnce(async () => {
            order.saspay = { ...openSession };
            return false;
        });
        expect((await service.startCheckout(ORDER_ID)).checkoutUrl).toBe('https://pay/s-old');
        expect(saspay.cancelSession).toHaveBeenCalledWith('s-new');
    });

    it.each([
        [{ status: 'PENDING' }, 'pending'],
        [{ status: 'PENDING', transactionStatus: 'PENDING' }, 'pending'],
        [{ status: 'PENDING', transactionStatus: 'FAILED' }, 'failed'],
        [{ status: 'PAID' }, 'pending'],
        [{ status: 'EXPIRED' }, 'expired'],
        [{ status: 'PAID', transactionStatus: 'SUCCESS', transactionReference: 'TXN-1' }, 'paid'],
    ])('traduit %j en « %s »', async (state, expected) => {
        const { service, remote, orders } = setup({ saspay: { ...openSession } });
        Object.assign(remote, state);
        expect((await service.getStatus(ORDER_ID)).status).toBe(expected);
        expect(orders.markPaidWithSaspay).toHaveBeenCalledTimes(expected === 'paid' ? 1 : 0);
    });

    it('un webhook « success » ne valide rien si SasPay dit encore PENDING', async () => {
        const { service, order, saspay } = setup({ saspay: { ...openSession } });
        await service.handleWebhook({ event: 'transaction.success', data: { id: 't-1', status: 'SUCCESS' } });
        expect(saspay.getSessionStatus).toHaveBeenCalledWith('s-old');
        expect(order.isPaid).toBe(false);
    });

    it('un webhook fait valider la commande que SasPay confirme', async () => {
        const { service, order, remote, orders } = setup({ saspay: { ...openSession } });
        Object.assign(remote, { status: 'PAID', transactionStatus: 'SUCCESS', transactionReference: 'TXN-1' });
        await service.handleWebhook({ event: 'transaction.success', data: { id: 't-1', network: 'mtn_cm' } });
        expect(order.isPaid).toBe(true);
        expect(orders.setSaspayNetwork).toHaveBeenCalledWith('t-1', 'mtn_cm');
    });
});

describe('OrderPaymentsService, paiement sans quitter le site', () => {
    const pay = (service: OrderPaymentsService, phone = '671234560') => service.payDirect(ORDER_ID, 'mtn_cm', phone);

    it('envoie la demande au numéro du client avec une clé d\'idempotence', async () => {
        const { service, order, saspay } = setup();
        expect(await pay(service)).toEqual({ status: 'pending', checkoutUrl: undefined });
        const [request, key] = saspay.createDirectPayment.mock.calls[0];
        expect(request).toMatchObject({ amount: '42000.00', network: 'mtn_cm', country: 'CM', customer: { phone: '+237671234560' } });
        expect(key).toBe(order.saspayAttempts[0].key);
    });

    it('refuse un numéro non camerounais sans rien envoyer', async () => {
        const { service, saspay } = setup();
        await expect(pay(service, '0612345678')).rejects.toThrow(BadRequestException);
        expect(saspay.createDirectPayment).not.toHaveBeenCalled();
    });

    it('n\'envoie pas une seconde demande tant que la première attend', async () => {
        const { service, saspay } = setup();
        await pay(service);
        expect((await pay(service)).status).toBe('pending');
        expect(saspay.createDirectPayment).toHaveBeenCalledTimes(1);
        await expect(service.startCheckout(ORDER_ID)).rejects.toThrow(ConflictException);
    });

    it('transmet la page de l\'opérateur quand il en impose une', async () => {
        const { service, saspay } = setup();
        saspay.createDirectPayment.mockResolvedValueOnce({ id: 'p-1', status: 'PENDING', checkoutUrl: 'https://orange/1' });
        expect((await pay(service)).checkoutUrl).toBe('https://orange/1');
    });

    it('permet de réessayer aussitôt après un refus', async () => {
        const { service, saspay } = setup();
        saspay.createDirectPayment.mockRejectedValueOnce(new SaspayRefusedError('422'));
        expect((await pay(service)).status).toBe('failed');
        expect((await pay(service)).status).toBe('pending');
    });

    it('ne laisse pas attendre le client quand SasPay est indisponible', async () => {
        const { service, order, saspay } = setup();
        saspay.createDirectPayment.mockRejectedValueOnce(new ServiceUnavailableException());
        await expect(pay(service)).rejects.toThrow(ServiceUnavailableException);
        expect(order.saspayAttempts[0].status).toBe('FAILED');
    });

    it('retrouve par webhook un paiement dont la réponse s\'est perdue', async () => {
        const { service, order, saspay, payment } = setup();
        saspay.createDirectPayment.mockRejectedValueOnce(new Error('timeout'));
        expect((await pay(service)).status).toBe('pending');
        payment.status = 'SUCCESS';
        await service.handleWebhook({ event: 'transaction.success', data: { id: 'p-9', network: 'mtn_cm', msisdn: '237671234560' } });
        expect(order.isPaid).toBe(true);
    });

    it('ferme la page SasPay ouverte plus tôt avant d\'envoyer la demande', async () => {
        const { service, saspay } = setup({ saspay: { ...openSession } });
        await pay(service);
        expect(saspay.cancelSession).toHaveBeenCalledWith('s-old');
    });

    it('n\'envoie rien si un paiement est en cours sur la page SasPay', async () => {
        const { service, remote, saspay } = setup({ saspay: { ...openSession } });
        remote.transactionStatus = 'PENDING';
        await expect(pay(service)).rejects.toThrow(ConflictException);
        expect(saspay.createDirectPayment).not.toHaveBeenCalled();
    });

    it('limite les demandes envoyées à un même numéro', async () => {
        const { service, orders, saspay } = setup();
        orders.countSaspayAttempts.mockResolvedValueOnce(6);
        await expect(pay(service)).rejects.toThrow('Trop de demandes');
        expect(saspay.createDirectPayment).not.toHaveBeenCalled();
    });

    it('valide la commande quand SasPay confirme, et signale un refus tardif', async () => {
        const paid = setup();
        await pay(paid.service);
        paid.payment.status = 'SUCCESS';
        expect((await paid.service.getStatus(ORDER_ID)).status).toBe('paid');

        const refused = setup();
        await pay(refused.service);
        refused.payment.status = 'FAILED';
        expect((await refused.service.getStatus(ORDER_ID)).status).toBe('failed');
    });
});
