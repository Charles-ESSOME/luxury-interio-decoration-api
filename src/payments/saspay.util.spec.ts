import { createHmac } from 'crypto';
import { cameroonMobile, customerFee, isSaspaySignatureValid, saspayCountryCode } from './saspay.util';

describe('isSaspaySignatureValid', () => {
    const secret = 'secret-de-test';
    const now = 1_800_000_000_000;
    const ts = String(now / 1000);
    const body = Buffer.from('{"event":"transaction.success", "data":{}}');
    const sign = (timestamp: string, key = secret) =>
        createHmac('sha256', key).update(`${timestamp}.${body.toString()}`).digest('hex');

    it('accepte une signature correcte et récente', () => {
        expect(isSaspaySignatureValid(body, sign(ts), ts, secret, now)).toBe(true);
    });

    it('refuse un corps modifié, un autre secret ou une signature mal formée', () => {
        expect(isSaspaySignatureValid(Buffer.from('{}'), sign(ts), ts, secret, now)).toBe(false);
        expect(isSaspaySignatureValid(body, sign(ts, 'autre'), ts, secret, now)).toBe(false);
        expect(isSaspaySignatureValid(body, 'zz', ts, secret, now)).toBe(false);
    });

    it('refuse un horodatage de plus de 5 minutes, même bien signé', () => {
        const old = String(now / 1000 - 301);
        expect(isSaspaySignatureValid(body, sign(old), old, secret, now)).toBe(false);
    });

    it('refuse tout tant que le secret n\'est pas configuré', () => {
        expect(isSaspaySignatureValid(body, sign(ts, ''), ts, '', now)).toBe(false);
        expect(isSaspaySignatureValid(body, sign(ts), ts, undefined, now)).toBe(false);
    });
});

describe('saspayCountryCode', () => {
    it('reconnaît les pays couverts et ignore les autres', () => {
        expect(saspayCountryCode('Cameroon')).toBe('CM');
        expect(saspayCountryCode('Côte d\'Ivoire')).toBe('CI');
        expect(saspayCountryCode('France')).toBeUndefined();
        expect(saspayCountryCode(undefined)).toBeUndefined();
    });
});

describe('cameroonMobile', () => {
    it.each(['671234560', '+237 6 71 23 45 60', '00237671234560', '237671234560'])('accepte %s', (phone) => {
        expect(cameroonMobile(phone)).toBe('+237671234560');
    });

    it.each(['', '233445566', '67123456', '+33612345678', undefined])('refuse %s', (phone) => {
        expect(cameroonMobile(phone)).toBeUndefined();
    });
});

describe('customerFee', () => {
    const tier = { percent: 6, fixed: 0, addedToCustomer: true };

    it('arrondit au franc supérieur et respecte plancher et plafond', () => {
        expect(customerFee(6000, [tier])).toBe(360);
        expect(customerFee(1010, [tier])).toBe(61);
        expect(customerFee(100, [{ ...tier, floor: 50 }])).toBe(50);
        expect(customerFee(100000, [{ ...tier, cap: 5000 }])).toBe(5000);
    });

    it('choisit le palier du montant, et rien hors palier', () => {
        const tiers = [{ ...tier, min: 1, max: 5000 }, { ...tier, percent: 3, min: 5001 }];
        expect(customerFee(10000, tiers)).toBe(300);
        expect(customerFee(0, tiers)).toBeUndefined();
    });

    it('n\'annonce aucun frais quand la boutique les prend en charge', () => {
        expect(customerFee(6000, [{ ...tier, addedToCustomer: false }])).toBe(0);
    });
});
