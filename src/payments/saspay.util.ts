import { createHmac, timingSafeEqual } from 'crypto';

/** Écart maximal accepté entre l'horodatage d'un webhook et l'horloge du serveur. */
const WEBHOOK_TOLERANCE_SECONDS = 300;

/**
 * Vérifie la signature d'un webhook SasPay : HMAC SHA-256 de « horodatage.corps »,
 * calculé sur le corps brut reçu.
 */
export function isSaspaySignatureValid(
    rawBody: Buffer | undefined,
    signature: string | undefined,
    timestamp: string | undefined,
    secret: string | undefined,
    nowMs = Date.now(),
): boolean {
    if (!rawBody || !signature || !timestamp || !secret) return false;
    if (!/^\d+$/.test(timestamp)) return false;
    if (Math.abs(nowMs / 1000 - Number(timestamp)) > WEBHOOK_TOLERANCE_SECONDS) return false;

    const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest();
    const received = Buffer.from(signature, 'hex');
    return received.length === expected.length && timingSafeEqual(received, expected);
}

/** Pays couverts par SasPay, sous les noms anglais que propose le site (et le nom français du Cameroun). */
const COUNTRY_CODES: Record<string, string> = {
    cameroon: 'CM', cameroun: 'CM', benin: 'BJ', 'burkina faso': 'BF', 'ivory coast': 'CI', "cote d'ivoire": 'CI',
    'democratic republic of the congo': 'CD', ghana: 'GH', guinea: 'GN', kenya: 'KE', mali: 'ML', malawi: 'MW',
    niger: 'NE', nigeria: 'NG', rwanda: 'RW', senegal: 'SN', togo: 'TG', tanzania: 'TZ', uganda: 'UG', zambia: 'ZM',
};

/** Code ISO du pays pour présélectionner les opérateurs, ou undefined si SasPay ne le couvre pas. */
export function saspayCountryCode(country?: string): string | undefined {
    const key = (country || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    return COUNTRY_CODES[key];
}

/** Opérateurs que le client peut utiliser sans quitter le site (demande envoyée sur son téléphone). */
export const DIRECT_NETWORKS = ['mtn_cm', 'orange_cm'] as const;
export type DirectNetwork = (typeof DIRECT_NETWORKS)[number];

/** Numéro mobile camerounais au format international, ou undefined s'il n'est pas valable. */
export function cameroonMobile(phone?: string): string | undefined {
    const digits = (phone || '').replace(/\D/g, '').replace(/^00/, '');
    const local = digits.length === 12 && digits.startsWith('237') ? digits.slice(3) : digits;
    return /^6\d{8}$/.test(local) ? `+237${local}` : undefined;
}

export interface FeeTier {
    min?: number;
    max?: number;
    percent: number;
    fixed: number;
    floor?: number;
    cap?: number;
    addedToCustomer: boolean;
}

/** Frais ajoutés au paiement du client, arrondis au franc supérieur ; undefined si aucun palier ne convient. */
export function customerFee(amount: number, tiers: FeeTier[]): number | undefined {
    const tier = tiers.find((t) => amount >= (t.min ?? 0) && amount <= (t.max || Infinity));
    if (!tier) return undefined;
    if (!tier.addedToCustomer) return 0;
    let fee = (amount * tier.percent) / 100 + tier.fixed;
    if (tier.floor) fee = Math.max(fee, tier.floor);
    if (tier.cap) fee = Math.min(fee, tier.cap);
    return Math.ceil(Number(fee.toFixed(4)));
}
