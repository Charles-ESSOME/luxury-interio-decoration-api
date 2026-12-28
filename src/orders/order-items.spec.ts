import { BadRequestException } from '@nestjs/common';
import { OrdersService } from './orders.service';

/** Prix et personnalisation des articles d'une commande, recalculés côté serveur. */
describe('OrdersService.create — articles', () => {
    const tableau = {
        _id: 'p1', name: 'Tableau', price: 18000, isPersonalizable: true,
        variants: [{ sku: 'T-30', price: 18000 }, { sku: 'T-70', price: 42000 }],
    };
    const chocolats = { _id: 'p2', name: 'Chocolats', price: 9500, variants: [] };

    const create = async (items: any[], extra: any = {}) => {
        const orderModel = { create: jest.fn(async (o: any) => ({ _id: 'o1', ...o })) };
        const products = { findManyByIds: async () => [tableau, chocolats] };
        const mails = new Proxy({}, { get: () => async () => undefined });
        const referrals = { resolveReferrer: async () => null };
        const service = new OrdersService(orderModel as any, products as any, mails as any, referrals as any);
        await service.create({ items, shippingFee: 0, discount: 0, shippingAddress: {}, ...extra } as any);
        return orderModel.create.mock.calls[0][0];
    };

    it('facture le prix de la variante choisie, retrouvée par sa référence', async () => {
        const order = await create([{ productId: 'p1', variantId: 'T-70', qty: 1, unitPrice: 1 }]);
        expect(order.subtotal).toBe(42000);
    });

    it('ignore une remise envoyée par le navigateur', async () => {
        const order = await create([{ productId: 'p2', qty: 1, unitPrice: 1 }], { discount: 9000 });
        expect([order.discount, order.totalAmount]).toEqual([0, 9500]);
    });

    it('refuse une variante inconnue', async () => {
        await expect(create([{ productId: 'p1', variantId: 'X', qty: 1, unitPrice: 1 }])).rejects.toThrow(BadRequestException);
    });

    it('garde le texte de personnalisation des seuls articles personnalisables', async () => {
        const order = await create([
            { productId: 'p1', variantId: 'T-30', qty: 1, unitPrice: 1, personalization: ' Awa & Paul ' },
            { productId: 'p2', qty: 1, unitPrice: 1, personalization: 'ignoré' },
        ]);
        expect(order.items.map((i: any) => i.personalization)).toEqual(['Awa & Paul', undefined]);
    });
});
