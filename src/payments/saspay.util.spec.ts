import { createHmac } from 'crypto';
import { isSaspaySignatureValid, saspayCountryCode } from './saspay.util';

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
