/**
 * Vrai si le jeton a été émis avant le dernier changement de mot de passe.
 * `iat` est en secondes : la date du changement est arrondie de la même façon,
 * pour que les jetons émis juste après restent valides.
 */
export function isSessionRevoked(iat: number | undefined, passwordChangedAt?: Date): boolean {
    if (!passwordChangedAt) return false;
    return (iat ?? 0) < Math.floor(passwordChangedAt.getTime() / 1000);
}
