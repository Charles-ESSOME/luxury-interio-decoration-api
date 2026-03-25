export function escapeRegExp(string: string): string {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // $& means the whole matched string
}

export function createDiacriticRegex(searchToken: string): RegExp {
    // 1. Échapper les caractères spéciaux regex au cas où
    let escaped = escapeRegExp(searchToken);
    
    // 2. Remplacer les voyelles de base par des groupes autorisant les accents
    // Utiliser i pour rendre le remplacement insensible à la casse dans la string initiale
    escaped = escaped
        .replace(/a/gi, '[aàâä]')
        .replace(/e/gi, '[eéèêë]')
        .replace(/i/gi, '[iîï]')
        .replace(/o/gi, '[oôö]')
        .replace(/u/gi, '[uùûü]')
        .replace(/c/gi, '[cç]');
        
    return new RegExp(escaped, 'i');
}
