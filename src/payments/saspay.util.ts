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
