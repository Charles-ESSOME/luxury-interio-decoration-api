import { buildReferralCode, normalizeReferralCode } from './referral-code.util';

describe('referral code util', () => {
    it('builds a readable code from the first name', () => {
        expect(buildReferralCode('Marie')).toMatch(/^MARIE-[A-HJ-NP-Z2-9]{4}$/);
    });

    it('strips accents and non letters, and truncates to 6 characters', () => {
        expect(buildReferralCode('Éléonore-Anne')).toMatch(/^ELEONO-[A-HJ-NP-Z2-9]{4}$/);
    });

    it('falls back when there is no usable first name', () => {
        expect(buildReferralCode('123')).toMatch(/^CLIENT-/);
        expect(buildReferralCode(undefined)).toMatch(/^CLIENT-/);
    });

    it('normalizes user input', () => {
        expect(normalizeReferralCode('  marie-7k2p ')).toBe('MARIE-7K2P');
    });
});
