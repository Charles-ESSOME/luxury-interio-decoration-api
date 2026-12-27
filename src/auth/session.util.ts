/**
 * Vrai si le jeton a été émis avant l'une des dates de coupure (changement de
 * mot de passe, déconnexion forcée). `iat` est en secondes : les dates sont
 * arrondies de la même façon, pour que les jetons émis juste après restent valides.
 */
export function isSessionRevoked(iat: number | undefined, ...cutoffs: Array<Date | undefined>): boolean {
    return cutoffs.some((date) => !!date && (iat ?? 0) < Math.floor(date.getTime() / 1000));
}
