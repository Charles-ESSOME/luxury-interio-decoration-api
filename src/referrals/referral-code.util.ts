import { randomInt } from 'crypto';

// Alphabet without ambiguous characters (0/O, 1/I).
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Build a readable referral code such as "MARIE-7K2P". */
export function buildReferralCode(firstName?: string): string {
    const base = (firstName || 'CLIENT')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z]/g, '')
        .toUpperCase()
        .slice(0, 6) || 'CLIENT';
    let suffix = '';
    for (let i = 0; i < 4; i++) suffix += ALPHABET[randomInt(ALPHABET.length)];
    return `${base}-${suffix}`;
}

export function normalizeReferralCode(code?: string): string {
    return (code || '').trim().toUpperCase();
}

/** Code lu dans une adresse : undefined s'il n'a pas la forme d'un code. */
export function cleanReferralCode(value: unknown): string | undefined {
    const code = typeof value === 'string' ? normalizeReferralCode(value) : '';
    return /^[A-Z0-9-]{3,30}$/.test(code) ? code : undefined;
}
