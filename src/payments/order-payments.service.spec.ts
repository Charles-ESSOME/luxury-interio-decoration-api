import { BadRequestException } from '@nestjs/common';
import { OrderPaymentsService } from './order-payments.service';

const ORDER_ID = '64b000000000000000000001';

/** Commande en mémoire et SasPay simulé : `remote` est l'état que SasPay rendrait. */
function setup(orderOverrides: any = {}) {
    const order: any = {
        _id: ORDER_ID, totalAmount: 42000, isPaid: false, status: 'pending',
        shippingAddress: { firstName: 'Awa', lastName: 'Ngo', email: 'awa@example.com', phone: '699000000', country: 'Cameroon' },
        ...orderOverrides,
    };
    const remote: any = { status: 'PENDING' };
    const saspay = {
        isConfigured: true,
        createCheckoutSession: jest.fn(async (_request: any) => ({ id: 's-new', checkoutUrl: 'https://pay/s-new' })),
        getSessionStatus: jest.fn(async (_id: string) => ({ ...remote })),
        cancelSession: jest.fn(async (_id: string) => undefined),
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
        findOpenSaspayOrders: jest.fn(async () => (order.isPaid ? [] : [order])),
        setSaspayNetwork: jest.fn(async () => undefined),
    };
    const config = { get: (_k: string, d?: string) => d };
    const service = new OrderPaymentsService(saspay as any, orders as any, config as any);
    return { service, order, remote, saspay, orders };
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
