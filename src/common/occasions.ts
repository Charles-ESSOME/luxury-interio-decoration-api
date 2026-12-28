/**
 * Occasions de cadeau. Les libellés et slogans affichés vivent dans le site et l'admin ;
 * ces identifiants sont aussi les adresses des pages /occasions/:slug du site.
 */
export const OCCASIONS = [
    'saint-valentin',
    'anniversaire',
    'mariage',
    'naissance',
    'fete-des-meres',
    'fetes',
] as const;

export type Occasion = (typeof OCCASIONS)[number];

/** Rubriques de la galerie d'inspirations : les occasions, plus les idées générales. */
export const GALLERY_CATEGORIES = [...OCCASIONS, 'idees'] as const;
