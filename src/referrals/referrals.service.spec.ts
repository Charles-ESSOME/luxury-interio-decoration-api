import { ReferralsService } from './referrals.service';
import { ReferralStatus } from './schemas/referral.schema';
import { OrderStatus } from '../orders/schemas/order.schema';

const oid = (n: string) => ({ toString: () => n, equals: (o: any) => String(o) === n, valueOf: () => n } as any);
const exec = <T>(v: T) => ({ exec: () => Promise.resolve(v), lean: () => ({ exec: () => Promise.resolve(v) }) });

function build(opts: {
    settings?: any;
    users?: Record<string, any>;
    byCode?: Record<string, any>;
    order?: any;
    existingReferral?: any;
    otherReferral?: any;
}) {
    const settings = { enabled: true, bonusPercent: 5, firstOrderOnly: true, trackingDays: 30, ...(opts.settings || {}) };
    const users = opts.users || {};
    const userModel: any = {
        findById: jest.fn((id: any) => exec(users[String(id)] ?? null)),
        findOne: jest.fn((q: any) => exec(opts.byCode?.[q.referralCode] ?? null)),
        updateOne: jest.fn(() => exec({})),
        findOneAndUpdate: jest.fn((_f: any, upd: any) => exec({ _id: oid('referrer'), creditBalance: upd.$inc?.creditBalance ?? 0 })),
    };
    const created: any[] = [];
    const referralModel: any = {
        findOne: jest.fn(() => exec(opts.existingReferral ?? null)),
        exists: jest.fn(() => Promise.resolve(opts.otherReferral ?? null)),
        create: jest.fn(async (d: any) => { created.push(d); return { _id: oid('ref1'), ...d }; }),
        findOneAndUpdate: jest.fn((_f: any, upd: any) => exec({ _id: oid('ref1'), referrerId: oid('referrer'), orderId: oid('o1'), bonusAmount: 500, bonusPercent: 5, ...upd })),
    };
    const txModel: any = { create: jest.fn(async (d: any) => d), exists: jest.fn(() => Promise.resolve(null)) };
    const orderModel: any = { findById: jest.fn(() => exec(opts.order ?? null)) };
    const settingsModel: any = { findOneAndUpdate: jest.fn(() => exec(settings)) };
    const mails: any = {
        sendReferralNewOrder: jest.fn(),
        sendReferralValidated: jest.fn(),
    };
    const service = new ReferralsService(userModel, orderModel, referralModel, txModel, settingsModel, mails);
    return { service, userModel, referralModel, txModel, mails, created };
}

const referrer = (extra: any = {}) => ({
    _id: oid('referrer'), email: 'marie@example.com', isActive: true, referralActive: true,
    referralCode: 'MARIE-7K2P', profile: { firstName: 'Marie', phone: '+237 600 000 001' }, creditBalance: 0, ...extra,
});

describe('ReferralsService.resolveReferrer', () => {
    it('returns the referrer for a valid code', async () => {
        const { service } = build({ byCode: { 'MARIE-7K2P': referrer() } });
        const r = await service.resolveReferrer('marie-7k2p', { email: 'paul@example.com' });
        expect(r?.referralCode).toBe('MARIE-7K2P');
    });

    it('ignores unknown, disabled or inactive referrers', async () => {
        expect(await build({}).service.resolveReferrer('NOPE-0000', {})).toBeNull();
        expect(await build({ byCode: { 'MARIE-7K2P': referrer({ referralActive: false }) } }).service.resolveReferrer('MARIE-7K2P', {})).toBeNull();
        expect(await build({ settings: { enabled: false }, byCode: { 'MARIE-7K2P': referrer() } }).service.resolveReferrer('MARIE-7K2P', {})).toBeNull();
    });

    it('blocks self-referral by email, phone and account', async () => {
        const b = build({ byCode: { 'MARIE-7K2P': referrer() }, users: { u1: { _id: oid('referrer'), email: 'x@y.z', profile: {} } } });
        expect(await b.service.resolveReferrer('MARIE-7K2P', { email: 'MARIE@example.com' })).toBeNull();
        expect(await b.service.resolveReferrer('MARIE-7K2P', { phone: '237600000001' })).toBeNull();
        expect(await b.service.resolveReferrer('MARIE-7K2P', { userId: 'u1' })).toBeNull();
    });

    it('keeps the first referrer of an already referred buyer', async () => {
        const first = referrer({ _id: oid('first'), referralCode: 'FIRST-AAAA' });
        const b = build({
            byCode: { 'MARIE-7K2P': referrer() },
            users: { u2: { _id: oid('u2'), email: 'paul@example.com', profile: {}, referredBy: oid('first') }, first },
        });
        const r = await b.service.resolveReferrer('MARIE-7K2P', { userId: 'u2' });
        expect(r?.referralCode).toBe('FIRST-AAAA');
    });
});

describe('ReferralsService.checkCode', () => {
    it('links a signed-in customer to the referrer as soon as the link is opened', async () => {
        const b = build({
            byCode: { 'MARIE-7K2P': referrer() },
            users: { u2: { _id: oid('u2'), email: 'paul@example.com', profile: {} } },
        });
        const res = await b.service.checkCode('MARIE-7K2P', { userId: 'u2' });
        expect(res).toMatchObject({ valid: true, referrerFirstName: 'Marie', trackingDays: 30, linked: true });
        expect(b.userModel.updateOne).toHaveBeenCalledWith(
            expect.objectContaining({ referredBy: { $exists: false } }),
            expect.objectContaining({ referredBy: expect.anything(), referredAt: expect.any(Date) }),
        );
    });

    it('does not write anything for an anonymous visitor', async () => {
        const b = build({ byCode: { 'MARIE-7K2P': referrer() } });
        expect(await b.service.checkCode('MARIE-7K2P', {})).toMatchObject({ valid: true, linked: false });
        expect(b.userModel.updateOne).not.toHaveBeenCalled();
    });
});

describe('ReferralsService.onOrderUpdated', () => {
    const baseOrder = (extra: any = {}) => ({
        _id: oid('o1'), referrerId: oid('referrer'), referralCode: 'MARIE-7K2P', userId: oid('u2'),
        isPaid: true, status: OrderStatus.CONFIRMED, totalAmount: 21000, shippingFee: 1000, creditUsed: 0,
        shippingAddress: { firstName: 'Paul', lastName: 'Ndi', email: 'paul@example.com' }, ...extra,
    });

    it('creates a pending referral on a paid order, bonus excludes shipping', async () => {
        const b = build({ order: baseOrder(), users: { referrer: referrer() } });
        await b.service.onOrderUpdated('o1');
        expect(b.created).toHaveLength(1);
        expect(b.created[0]).toMatchObject({ status: ReferralStatus.PENDING, orderAmount: 20000, bonusAmount: 1000 });
        expect(b.mails.sendReferralNewOrder).toHaveBeenCalled();
    });

    it('does not create a referral for an unpaid order', async () => {
        const b = build({ order: baseOrder({ isPaid: false }) });
        await b.service.onOrderUpdated('o1');
        expect(b.created).toHaveLength(0);
    });

    it('respects first-order-only', async () => {
        const b = build({ order: baseOrder(), otherReferral: { _id: 'prev' } });
        await b.service.onOrderUpdated('o1');
        expect(b.created).toHaveLength(0);
    });

    it('credits the referrer when the order is delivered', async () => {
        const existing = { _id: oid('ref1'), status: ReferralStatus.PENDING };
        const b = build({ order: baseOrder({ status: OrderStatus.DELIVERED }), existingReferral: existing, users: { referrer: referrer() } });
        await b.service.onOrderUpdated('o1');
        expect(b.txModel.create).toHaveBeenCalledWith(expect.objectContaining({ type: 'referral_bonus', amount: 500 }));
        expect(b.mails.sendReferralValidated).toHaveBeenCalled();
    });

    it('cancels without touching the balance when the bonus was never validated', async () => {
        const existing = { _id: oid('ref1'), status: ReferralStatus.PENDING };
        const b = build({ order: baseOrder({ status: OrderStatus.CANCELLED }), existingReferral: existing });
        await b.service.onOrderUpdated('o1');
        expect(b.referralModel.findOneAndUpdate).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ status: ReferralStatus.CANCELLED }), expect.anything());
        expect(b.txModel.create).not.toHaveBeenCalled();
    });
});
