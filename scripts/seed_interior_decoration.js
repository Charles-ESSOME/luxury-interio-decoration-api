/**
 * ============================================================
 * DÉCO INTÉRIEUR — Script de Seed MongoDB
 * ============================================================
 *
 * Usage :
 *   npm run seed:decoration
 *   (ou) node scripts/seed_interior_decoration.js
 *
 * Variables d'environnement (.env) :
 *   MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/deco
 *   DB_NAME=luxury-interior
 *
 * Comportement :
 *   1. Supprime et recrée les collections categories et products
 *   2. Insère 8 catégories de décoration intérieure
 *   3. Insère 10+ produits réalistes par catégorie (80+ produits)
 *   4. Chaque produit a : nom, descriptions, prix, variantes, images, tags, SKU
 * ============================================================
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const { MongoClient, ObjectId } = require('mongodb');

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/luxury-interior';
const DB_NAME = process.env.DB_NAME || 'luxury-interior';

// ── Helpers ──────────────────────────────────────────────────

function slugify(text) {
  return text.toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function generateSKU(category, index, variant) {
  const catCode = category.substring(0, 3).toUpperCase();
  const varCode = variant ? `-${variant.substring(0, 3).toUpperCase()}` : '';
  return `DI-${catCode}${String(index).padStart(3, '0')}${varCode}`;
}

// Hash function to safely convert string to numeric lock for loremflickr
function getObjHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash) % 30000;
}

// Curated, HTTP-verified high-resolution Unsplash images per category
const CATEGORY_IMAGE_POOLS = {
  'Tableaux Décoratifs': [
    'https://images.unsplash.com/photo-1534986622832-777a66b043bc?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1505691938895-1758d7feb511?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1704121112762-86661f0ae5a7?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=800&q=80',
  ],
  'Miroirs': [
    'https://images.unsplash.com/photo-1631679706909-1844bbd07221?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1691662998129-39a3b5c7f319?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1628744876657-abd5086695dc?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1513716875652-59c99449ee70?auto=format&fit=crop&w=800&q=80',
  ],
  'Horloges Murales': [
    'https://images.unsplash.com/photo-1730751531510-4ed8c6d71c1f?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1725783522034-38c4a2cb6828?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1760723134845-2a562b322fd4?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1513096155793-04ca16dad383?auto=format&fit=crop&w=800&q=80',
  ],
  'Photos Décoratives': [
    'https://images.unsplash.com/photo-1763690792486-812722ffb455?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1778170490830-0aab301e75bd?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1534986622832-777a66b043bc?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=800&q=80',
  ],
  'Accessoires Déco': [
    'https://images.unsplash.com/photo-1772459125358-e587337c4a92?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1792541844474-e49059c13a25?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1671820834050-89eec0d53240?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1490312278390-ab64016e0aa9?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1649011327045-624a1bd2c3e7?auto=format&fit=crop&w=800&q=80',
  ],
  'Pots de Fleurs': [
    'https://images.unsplash.com/photo-1581926673903-bea7b1c22522?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1545241047-6083a3684587?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1485955900006-10f4d324d411?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1651126179228-c2e55431dd2a?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1633594308237-3dcfa56b4e69?auto=format&fit=crop&w=800&q=80',
  ],
  'Tableaux d\'Art': [
    'https://images.unsplash.com/photo-1561214115-f2f134cc4912?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1536924940846-227afb31e2a5?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1704121112762-86661f0ae5a7?auto=format&fit=crop&w=800&q=80',
  ],
  'Décoration Murale': [
    'https://images.unsplash.com/photo-1529066745603-f368fa6d32de?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1556228453-efd6c1ff04f6?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1651126179228-c2e55431dd2a?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1633594308237-3dcfa56b4e69?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1556910602-38f53e68e15d?auto=format&fit=crop&w=800&q=80',
  ],
};

function getCategoryImage(category) {
  const pool = CATEGORY_IMAGE_POOLS[category];
  return pool && pool.length > 0
    ? pool[0]
    : 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=800&q=80';
}

function getImages(category, productName, productIndex = 0, count = 3) {
  const pool = CATEGORY_IMAGE_POOLS[category] || [
    'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=800&q=80',
  ];
  const images = [];
  const total = Math.min(count, pool.length);
  for (let i = 0; i < total; i++) {
    const url = pool[(productIndex + i) % pool.length];
    images.push({
      url,
      alt: productName,
      isPrimary: i === 0,
    });
  }
  return images;
}

// ── Categories Data ──────────────────────────────────────────

const CATEGORIES = [
  {
    name: 'Tableaux Décoratifs',
    description: 'Sublimez vos murs avec notre collection de tableaux décoratifs. Art moderne, abstrait et contemporain pour tous les intérieurs.',
    seoDescription: 'Achetez des tableaux décoratifs haut de gamme pour votre intérieur. Art mural moderne, abstrait, minimaliste. Livraison rapide.',
    sortOrder: 1,
  },
  {
    name: 'Miroirs',
    description: 'Des miroirs design et élégants qui ajoutent lumière et profondeur à vos espaces. Miroirs ronds, rectangulaires, art déco.',
    seoDescription: 'Miroirs décoratifs design pour salon, chambre et entrée. Miroirs ronds, rectangulaires, vintage et modernes.',
    sortOrder: 2,
  },
  {
    name: 'Horloges Murales',
    description: 'Horloges murales design qui allient fonctionnalité et esthétisme. Pièces uniques pour votre intérieur.',
    seoDescription: 'Horloges murales design et modernes. Grande horloge murale, horloge murale bois, métal. Décoration intérieure.',
    sortOrder: 3,
  },
  {
    name: 'Photos Décoratives',
    description: 'Cadres photos et impressions décoratives pour personnaliser votre intérieur avec style et élégance.',
    seoDescription: 'Photos décoratives encadrées, cadres photos design, impressions artistiques pour décoration murale.',
    sortOrder: 4,
  },
  {
    name: 'Accessoires Déco',
    description: 'Vases, bougies, sculptures et objets décoratifs pour apporter la touche finale à votre décoration.',
    seoDescription: 'Accessoires de décoration intérieure : vases, bougies, sculptures, objets design. Livraison rapide.',
    sortOrder: 5,
  },
  {
    name: 'Pots de Fleurs',
    description: 'Pots de fleurs design en céramique, béton et métal pour sublimer vos plantes d\'intérieur.',
    seoDescription: 'Pots de fleurs décoratifs pour plantes d\'intérieur. Pots en céramique, béton, métal. Design moderne.',
    sortOrder: 6,
  },
  {
    name: 'Tableaux d\'Art',
    description: 'Œuvres d\'art originales et reproductions de qualité pour les amateurs d\'art contemporain.',
    seoDescription: 'Tableaux d\'art contemporain et moderne. Peintures originales, reproductions, art abstrait pour décoration murale.',
    sortOrder: 7,
  },
  {
    name: 'Décoration Murale',
    description: 'Étagères flottantes, macramés, plaques murales et autres éléments pour habiller vos murs avec style.',
    seoDescription: 'Décoration murale : étagères, macramé, stickers, plaques décoratives. Idées déco murale moderne.',
    sortOrder: 8,
  },
];

// ── Products Data ────────────────────────────────────────────

function generateProducts() {
  const products = [];

  // ── Tableaux Décoratifs ──
  const tableaux = [
    { name: 'Tableau Abstrait Bleu Océan', desc: 'Peinture abstraite aux tons bleus inspirée de l\'océan. Toile tendue sur cadre en bois de pin.', price: 12500, tags: ['abstrait', 'bleu', 'océan', 'moderne'] },
    { name: 'Triptyque Moderne Géométrique', desc: 'Ensemble de 3 tableaux géométriques aux couleurs pastel. Idéal pour un salon contemporain.', price: 25000, tags: ['triptyque', 'géométrique', 'pastel', 'salon'] },
    { name: 'Tableau Paysage Montagne Dorée', desc: 'Magnifique paysage de montagne aux teintes dorées et cuivrées. Impression haute définition sur toile.', price: 15000, tags: ['paysage', 'montagne', 'doré', 'nature'] },
    { name: 'Tableau Minimaliste Ligne Continue', desc: 'Art minimaliste avec dessin au trait continu. Élégance et simplicité pour un intérieur épuré.', price: 8500, tags: ['minimaliste', 'ligne', 'épuré', 'simple'] },
    { name: 'Tableau Floral Scandinave', desc: 'Illustration florale dans un style scandinave. Couleurs douces et design botanique.', price: 9500, tags: ['floral', 'scandinave', 'botanique', 'doux'] },
    { name: 'Tableau Coucher de Soleil Luxe', desc: 'Coucher de soleil peint à la main avec des détails dorés en relief. Pièce unique.', price: 35000, tags: ['coucher-soleil', 'luxe', 'doré', 'peint-main'] },
    { name: 'Tableau Portrait Moderne Femme', desc: 'Portrait féminin moderne aux couleurs vives. Style pop art contemporain.', price: 18000, tags: ['portrait', 'femme', 'pop-art', 'coloré'] },
    { name: 'Duo Tableaux Noir et Or', desc: 'Paire de tableaux assortis en noir et or. Design luxueux pour salon ou chambre.', price: 22000, tags: ['duo', 'noir', 'or', 'luxe'] },
    { name: 'Tableau Nature Morte Contemporaine', desc: 'Interprétation moderne de nature morte classique. Tons neutres et élégants.', price: 14000, tags: ['nature-morte', 'contemporain', 'neutre', 'classique'] },
    { name: 'Tableau Carte du Monde Vintage', desc: 'Carte du monde style vintage imprimée sur toile. Parfait pour un bureau ou un salon.', price: 11000, tags: ['carte', 'monde', 'vintage', 'bureau'] },
  ];

  // ── Miroirs ──
  const miroirs = [
    { name: 'Miroir Rond Doré 60cm', desc: 'Miroir rond avec cadre en métal doré brossé. Diamètre 60cm. Élégance intemporelle.', price: 18000, tags: ['rond', 'doré', 'métal', 'élégant'] },
    { name: 'Miroir Soleil Art Déco', desc: 'Miroir soleil inspiré du style Art Déco. Rayons en métal doré. Diamètre total 80cm.', price: 28000, tags: ['soleil', 'art-deco', 'doré', 'vintage'] },
    { name: 'Miroir Rectangulaire Cadre Bois', desc: 'Grand miroir rectangulaire avec cadre en bois massif naturel. 120x80cm.', price: 32000, tags: ['rectangulaire', 'bois', 'naturel', 'grand'] },
    { name: 'Miroir Hexagonal Moderne', desc: 'Miroir hexagonal au design moderne avec cadre fin en métal noir. Lot de 3 tailles.', price: 15000, tags: ['hexagonal', 'moderne', 'noir', 'lot'] },
    { name: 'Miroir Asymétrique Design', desc: 'Miroir aux formes organiques asymétriques. Design contemporain et unique.', price: 22000, tags: ['asymétrique', 'organique', 'design', 'unique'] },
    { name: 'Miroir Vénitien Classique', desc: 'Miroir d\'inspiration vénitienne avec ornements sculptés. Finition vieillie élégante.', price: 45000, tags: ['vénitien', 'classique', 'sculpté', 'vieilli'] },
    { name: 'Miroir Capsule Métal Noir', desc: 'Miroir en forme de capsule avec cadre métal noir mat. Style industriel chic.', price: 16000, tags: ['capsule', 'noir', 'industriel', 'chic'] },
    { name: 'Miroir Oversize Plein Pied', desc: 'Grand miroir plein pied avec cadre fin. Parfait pour une chambre ou un dressing.', price: 38000, tags: ['oversize', 'plein-pied', 'chambre', 'dressing'] },
    { name: 'Miroir Tressé Naturel', desc: 'Miroir rond avec cadre tressé en fibres naturelles. Ambiance bohème et chaleureuse.', price: 14000, tags: ['tressé', 'naturel', 'bohème', 'chaleureux'] },
    { name: 'Miroir LED Salle de Bain', desc: 'Miroir avec éclairage LED intégré et anti-buée. Touche tactile. 70x50cm.', price: 25000, tags: ['led', 'salle-de-bain', 'anti-buée', 'tactile'] },
  ];

  // ── Horloges Murales ──
  const horloges = [
    { name: 'Horloge Murale Métal Doré 50cm', desc: 'Horloge murale en métal doré avec aiguilles élégantes. Mouvement silencieux. Diamètre 50cm.', price: 15000, tags: ['métal', 'doré', 'silencieux', 'élégant'] },
    { name: 'Horloge Industrielle Engrenages', desc: 'Horloge style industriel avec engrenages apparents. Métal et verre. Diamètre 60cm.', price: 22000, tags: ['industriel', 'engrenages', 'métal', 'verre'] },
    { name: 'Horloge Bois Scandinave', desc: 'Horloge murale en bois de chêne naturel. Design scandinave épuré et minimaliste.', price: 12000, tags: ['bois', 'chêne', 'scandinave', 'minimaliste'] },
    { name: 'Horloge Moderne Noir Mat', desc: 'Horloge murale au design ultra-moderne en métal noir mat. Chiffres en relief.', price: 18000, tags: ['moderne', 'noir', 'mat', 'relief'] },
    { name: 'Horloge Murale 3D Créative', desc: 'Horloge murale avec chiffres en 3D adhésifs. Effet décoratif spectaculaire.', price: 8500, tags: ['3D', 'adhésif', 'créatif', 'spectaculaire'] },
    { name: 'Horloge Pendule Design', desc: 'Horloge à pendule au design contemporain. Balancier en laiton. Mouvement précis.', price: 28000, tags: ['pendule', 'laiton', 'contemporain', 'précis'] },
    { name: 'Horloge Murale Double Face', desc: 'Horloge double face style gare. Fer forgé noir. Parfaite pour une entrée.', price: 20000, tags: ['double-face', 'gare', 'fer-forgé', 'entrée'] },
    { name: 'Horloge Murale Marbre Blanc', desc: 'Horloge en marbre blanc avec aiguilles dorées. Luxe et raffinement.', price: 32000, tags: ['marbre', 'blanc', 'doré', 'luxe'] },
    { name: 'Horloge Murale Néon LED', desc: 'Horloge murale avec rétro-éclairage LED multicolore. Télécommande incluse.', price: 14000, tags: ['néon', 'LED', 'multicolore', 'télécommande'] },
    { name: 'Horloge Coucou Moderne', desc: 'Réinterprétation moderne du coucou traditionnel. Design épuré en bois laqué.', price: 16000, tags: ['coucou', 'moderne', 'bois', 'laqué'] },
  ];

  // ── Photos Décoratives ──
  const photos = [
    { name: 'Set de 6 Cadres Photos Galerie', desc: 'Ensemble de 6 cadres photos en bois pour créer un mur galerie. Différentes tailles.', price: 12000, tags: ['set', 'galerie', 'bois', 'mur'] },
    { name: 'Cadre Photo Flottant en Verre', desc: 'Cadre photo en verre double face. L\'image semble flotter. Élégant et moderne.', price: 5500, tags: ['flottant', 'verre', 'moderne', 'élégant'] },
    { name: 'Photo Architecture Noir et Blanc', desc: 'Impression architecturale en noir et blanc sur papier photo premium. Cadre aluminium.', price: 18000, tags: ['architecture', 'noir-blanc', 'premium', 'aluminium'] },
    { name: 'Poster Botanique Palmier', desc: 'Poster de palmier tropical sur papier mat épais. Format A2. Cadre non inclus.', price: 4500, tags: ['botanique', 'palmier', 'tropical', 'poster'] },
    { name: 'Triptyque Photos Plage Coucher Soleil', desc: 'Ensemble de 3 photos de plage au coucher du soleil. Impressions sur toile.', price: 22000, tags: ['triptyque', 'plage', 'coucher-soleil', 'toile'] },
    { name: 'Cadre Multi-Photos Famille', desc: 'Cadre multi-photos pour 12 photos. Cadre en bois blanc. Mur de souvenirs.', price: 9500, tags: ['multi-photos', 'famille', 'bois', 'blanc'] },
    { name: 'Photo Panoramique New York', desc: 'Photo panoramique de Manhattan de nuit. Impression acrylique haute définition.', price: 28000, tags: ['panoramique', 'new-york', 'acrylique', 'nuit'] },
    { name: 'Cadre Photo Digital WiFi', desc: 'Cadre photo numérique 10 pouces avec WiFi. Partagez vos photos depuis votre smartphone.', price: 35000, tags: ['digital', 'wifi', 'numérique', 'connecté'] },
    { name: 'Affiche Citation Inspirante', desc: 'Affiche typographique avec citation inspirante. Impression sur papier texturé. Cadre inclus.', price: 6500, tags: ['citation', 'typographie', 'inspirant', 'texturé'] },
    { name: 'Photo Abstrait Marble Rose', desc: 'Impression d\'art abstrait effet marble rose et or. Sur toile giclée premium.', price: 15000, tags: ['abstrait', 'marble', 'rose', 'or'] },
  ];

  // ── Accessoires Déco ──
  const accessoires = [
    { name: 'Vase Céramique Blanc Ondulé', desc: 'Vase en céramique blanche avec texture ondulée. Fait main. Hauteur 25cm.', price: 8500, tags: ['vase', 'céramique', 'blanc', 'fait-main'] },
    { name: 'Set de 3 Bougies Parfumées Luxe', desc: 'Coffret de 3 bougies parfumées dans des pots en verre fumé. Cire de soja naturelle.', price: 12000, tags: ['bougies', 'parfumées', 'luxe', 'soja'] },
    { name: 'Sculpture Abstraite Résine Dorée', desc: 'Sculpture abstraite en résine avec finition dorée. Pièce d\'art décorative.', price: 22000, tags: ['sculpture', 'résine', 'dorée', 'art'] },
    { name: 'Plateau Décoratif Marbre', desc: 'Plateau décoratif en vrai marbre avec poignées dorées. Idéal pour table basse.', price: 18000, tags: ['plateau', 'marbre', 'doré', 'table-basse'] },
    { name: 'Livre Décoratif Design d\'Intérieur', desc: 'Livre factice décoratif sur le design d\'intérieur. Couverture rigide premium.', price: 5500, tags: ['livre', 'design', 'décoratif', 'couverture'] },
    { name: 'Sablier Décoratif Verre et Métal', desc: 'Sablier décoratif avec structure en métal doré et verre. Sable noir. Hauteur 20cm.', price: 9500, tags: ['sablier', 'verre', 'métal', 'doré'] },
    { name: 'Guirlande Lumineuse Boule Coton', desc: 'Guirlande lumineuse avec 20 boules de coton. Couleurs neutres. Longueur 3m.', price: 6500, tags: ['guirlande', 'lumineuse', 'coton', 'neutre'] },
    { name: 'Diffuseur de Parfum Roseau', desc: 'Diffuseur de parfum ambiant avec bâtons de roseau. Fragrance bois de santal.', price: 7500, tags: ['diffuseur', 'parfum', 'roseau', 'santal'] },
    { name: 'Boîte Rangement Déco Cuir', desc: 'Boîte de rangement décorative en simili-cuir avec couvercle doré. Lot de 2.', price: 11000, tags: ['boîte', 'rangement', 'cuir', 'doré'] },
    { name: 'Statuette Lion Résine Noir Mat', desc: 'Statuette de lion en résine noir mat. Symbole de force et d\'élégance. Hauteur 30cm.', price: 14000, tags: ['statuette', 'lion', 'résine', 'noir'] },
  ];

  // ── Pots de Fleurs ──
  const pots = [
    { name: 'Pot Céramique Scandinave Blanc', desc: 'Pot de fleurs en céramique blanche avec soucoupe. Design scandinave épuré.', price: 4500, tags: ['céramique', 'blanc', 'scandinave', 'soucoupe'] },
    { name: 'Pot Béton Industriel Rond', desc: 'Pot en béton brut avec finition lisse. Style industriel moderne. Diamètre 15cm.', price: 5500, tags: ['béton', 'industriel', 'rond', 'brut'] },
    { name: 'Cache-Pot Tressé Naturel', desc: 'Cache-pot en jonc de mer tressé à la main. Ambiance naturelle et bohème.', price: 6000, tags: ['tressé', 'jonc', 'naturel', 'bohème'] },
    { name: 'Pot Suspendu Macramé et Céramique', desc: 'Pot suspendu avec support macramé fait main et pot en céramique. Longueur 80cm.', price: 8500, tags: ['suspendu', 'macramé', 'céramique', 'fait-main'] },
    { name: 'Jardinière Métal Doré Sur Pied', desc: 'Jardinière en métal doré avec pieds fins. Hauteur 60cm. Élégante et moderne.', price: 15000, tags: ['jardinière', 'métal', 'doré', 'pieds'] },
    { name: 'Pot Auto-Arrosant Intelligent', desc: 'Pot de fleurs avec système d\'auto-arrosage intégré. Indicateur de niveau d\'eau.', price: 12000, tags: ['auto-arrosant', 'intelligent', 'indicateur', 'technologie'] },
    { name: 'Ensemble 3 Pots Terracotta', desc: 'Set de 3 pots en terracotta de tailles différentes. Style méditerranéen authentique.', price: 9500, tags: ['terracotta', 'ensemble', 'méditerranéen', 'authentique'] },
    { name: 'Pot Géométrique Cuivre', desc: 'Pot de forme géométrique en métal cuivré. Design facetté original. Diamètre 12cm.', price: 7000, tags: ['géométrique', 'cuivre', 'facetté', 'métal'] },
    { name: 'Grand Pot Noir Mat Sol', desc: 'Grand pot de sol en fibre de verre noir mat. Léger et résistant. Hauteur 70cm.', price: 18000, tags: ['grand', 'sol', 'fibre-verre', 'noir'] },
    { name: 'Pot Mural Demi-Cercle', desc: 'Pot de fleurs mural en demi-cercle. Se fixe directement au mur. Céramique blanche.', price: 5000, tags: ['mural', 'demi-cercle', 'céramique', 'blanc'] },
  ];

  // ── Tableaux d'Art ──
  const art = [
    { name: 'Peinture Abstraite Grand Format', desc: 'Peinture abstraite à l\'acrylique sur toile grand format 120x80cm. Tons bleus et dorés.', price: 45000, tags: ['peinture', 'abstraite', 'grand-format', 'acrylique'] },
    { name: 'Art Contemporain Figuratif', desc: 'Tableau figuratif contemporain. Technique mixte sur toile. Signé par l\'artiste.', price: 55000, tags: ['contemporain', 'figuratif', 'mixte', 'signé'] },
    { name: 'Impression d\'Art Pop Art', desc: 'Impression pop art colorée sur toile. Style Andy Warhol. Format 60x60cm.', price: 12000, tags: ['pop-art', 'coloré', 'warhol', 'impression'] },
    { name: 'Tableau Expressionniste Moderne', desc: 'Peinture expressionniste aux couleurs intenses. Huile sur toile. 100x100cm.', price: 48000, tags: ['expressionniste', 'huile', 'intense', 'moderne'] },
    { name: 'Lithographie Numérotée', desc: 'Lithographie d\'art numérotée et signée. Tirage limité à 100 exemplaires.', price: 35000, tags: ['lithographie', 'numérotée', 'signée', 'limitée'] },
    { name: 'Tableau Street Art Urbain', desc: 'Reproduction d\'art urbain style street art. Impression giclée sur toile. 80x120cm.', price: 18000, tags: ['street-art', 'urbain', 'giclée', 'toile'] },
    { name: 'Art Digital Imprimé Futuriste', desc: 'Art digital futuriste imprimé sur aluminium brossé. Effet métallique unique.', price: 28000, tags: ['digital', 'futuriste', 'aluminium', 'métallique'] },
    { name: 'Aquarelle Originale Paysage', desc: 'Aquarelle originale peinte à la main. Paysage de campagne. 40x30cm avec passe-partout.', price: 25000, tags: ['aquarelle', 'originale', 'paysage', 'campagne'] },
    { name: 'Tableau Calligraphie Japonaise', desc: 'Calligraphie japonaise sur papier de riz monté sur toile. Art zen et sérénité.', price: 16000, tags: ['calligraphie', 'japonaise', 'zen', 'riz'] },
    { name: 'Art Génératif sur Toile', desc: 'Art génératif créé par algorithme et imprimé en haute résolution. Pièce unique.', price: 22000, tags: ['génératif', 'algorithme', 'haute-résolution', 'unique'] },
  ];

  // ── Décoration Murale ──
  const decoMurale = [
    { name: 'Étagère Murale Flottante Bois', desc: 'Étagère murale flottante invisible en bois de noyer. Lot de 3 tailles. Design épuré.', price: 12000, tags: ['étagère', 'flottante', 'bois', 'noyer'] },
    { name: 'Macramé Mural Bohème Grand', desc: 'Suspension macramé murale fait main en coton naturel. Largeur 60cm.', price: 15000, tags: ['macramé', 'bohème', 'coton', 'fait-main'] },
    { name: 'Panneau Mural 3D Géométrique', desc: 'Panneaux muraux 3D en PVC avec motifs géométriques. Pack de 12 panneaux 50x50cm.', price: 28000, tags: ['panneau', '3D', 'PVC', 'géométrique'] },
    { name: 'Décoration Murale Métal Arbre de Vie', desc: 'Décoration murale en métal découpé au laser représentant l\'arbre de vie. 80cm.', price: 22000, tags: ['métal', 'arbre-de-vie', 'laser', 'découpé'] },
    { name: 'Tête de Lit Murale Rotin', desc: 'Tête de lit décorative en rotin naturel. Style bohème chic. Largeur 160cm.', price: 35000, tags: ['tête-de-lit', 'rotin', 'bohème', 'naturel'] },
    { name: 'Attrape-Rêves Décoratif XL', desc: 'Grand attrape-rêves décoratif avec plumes et perles. Diamètre 40cm.', price: 8500, tags: ['attrape-rêves', 'plumes', 'perles', 'XL'] },
    { name: 'Lettres Lumineuses LED', desc: 'Lettres décoratives LED personnalisables. Choisissez votre mot. Lumière chaude.', price: 11000, tags: ['lettres', 'LED', 'lumineuse', 'personnalisable'] },
    { name: 'Horloge Murale Décorative XXL', desc: 'Horloge murale décorative extra-large avec chiffres romains. Diamètre 120cm.', price: 38000, tags: ['horloge', 'XXL', 'chiffres-romains', 'xxl'] },
    { name: 'Plaque Murale Vintage Métal', desc: 'Plaque murale vintage en métal embossé. Messages inspirants. Style rétro.', price: 4500, tags: ['plaque', 'vintage', 'métal', 'rétro'] },
    { name: 'Guirlande de Photos avec Pinces', desc: 'Guirlande à accrocher avec mini pinces en bois pour photos. Longueur 2m. LED incluses.', price: 5500, tags: ['guirlande', 'photos', 'pinces', 'LED'] },
  ];

  const allCategoryProducts = [
    { category: 'Tableaux Décoratifs', items: tableaux },
    { category: 'Miroirs', items: miroirs },
    { category: 'Horloges Murales', items: horloges },
    { category: 'Photos Décoratives', items: photos },
    { category: 'Accessoires Déco', items: accessoires },
    { category: 'Pots de Fleurs', items: pots },
    { category: 'Tableaux d\'Art', items: art },
    { category: 'Décoration Murale', items: decoMurale },
  ];

  // Sizes & Colors for variants
  const sizes = ['Petit', 'Moyen', 'Grand'];
  const sizeMultipliers = { 'Petit': 0.7, 'Moyen': 1.0, 'Grand': 1.4 };
  const colorOptions = ['Noir', 'Blanc', 'Or', 'Bleu', 'Gris', 'Bois Naturel'];

  for (const { category, items } of allCategoryProducts) {
    items.forEach((item, idx) => {
      const slug = slugify(item.name);
      const images = getImages(category, item.name, idx, 3);
      
      // Generate 3-6 variants per product
      const variants = [];
      const variantColors = colorOptions.slice(0, 2 + Math.floor(Math.random() * 3));
      
      for (const size of sizes) {
        for (const color of variantColors.slice(0, 2)) {
          const varPrice = Math.round(item.price * sizeMultipliers[size] / 100) * 100;
          const sku = generateSKU(category, idx + 1, `${size}-${color}`);
          variants.push({
            sku,
            attributes: { color, size, style: 'Moderne', material: 'Toile' },
            price: varPrice,
            stock: 10 + Math.floor(Math.random() * 50),
            weight: 500 + Math.floor(Math.random() * 3000),
          });
        }
      }

      products.push({
        name: item.name,
        slug,
        description: item.desc,
        categoryName: category,
        images,
        variants,
        price: item.price,
        stock: variants.reduce((sum, v) => sum + v.stock, 0),
        tags: item.tags,
        isFeatured: idx < 2, // First 2 products per category are featured
        isActive: true,
        seo: {
          title: `${item.name} | Déco Intérieur — Boutique Décoration`,
          description: item.desc.substring(0, 160),
        },
        weight: 800 + Math.floor(Math.random() * 2000),
        dimensions: {
          width: 20 + Math.floor(Math.random() * 80),
          height: 20 + Math.floor(Math.random() * 80),
          depth: 2 + Math.floor(Math.random() * 20),
        },
      });
    });
  }

  return products;
}

// ══════════════════════════════════════════════════════════════
// SEED PRINCIPAL
// ══════════════════════════════════════════════════════════════

async function seed() {
  const client = new MongoClient(MONGO_URI);
  try {
    console.log('\n' + '═'.repeat(60));
    console.log(' DÉCO INTÉRIEUR — Seed MongoDB');
    console.log('═'.repeat(60));

    console.log('\n🔌 Connexion MongoDB…');
    await client.connect();
    const db = client.db(DB_NAME);
    console.log(`✅ Connecté à "${DB_NAME}"`);

    const colCategories = db.collection('categories');
    const colProducts = db.collection('products');
    const colGalleries = db.collection('galleryitems'); // Mongoose pluralizes GalleryItem to galleryitems

    // ── ÉTAPE 1 — Clean existing data ──
    console.log('\n🗑️ Nettoyage des collections existantes…');
    await colCategories.deleteMany({});
    await colProducts.deleteMany({});
    await colGalleries.deleteMany({});
    console.log('✅ Collections nettoyées');

    // ── ÉTAPE 2 — Insert Categories ──
    console.log('\n📂 [1/2] Insertion des catégories…');
    const categoryMap = {};
    const now = new Date();

    for (const cat of CATEGORIES) {
      const slug = slugify(cat.name);

      const catDoc = {
        _id: new ObjectId(),
        name: cat.name,
        slug,
        description: cat.description,
        seoDescription: cat.seoDescription,
        image: getCategoryImage(cat.name),
        sortOrder: cat.sortOrder,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };

      await colCategories.insertOne(catDoc);
      categoryMap[cat.name] = catDoc._id;
      console.log(`  ✅ "${cat.name}" → ${catDoc._id}`);
    }

    // ── ÉTAPE 3 — Insert Products ──
    console.log('\n🛍️ [2/2] Insertion des produits…');
    const products = generateProducts();
    let created = 0;

    for (const prod of products) {
      const categoryId = categoryMap[prod.categoryName] || null;
      const productDoc = {
        _id: new ObjectId(),
        name: prod.name,
        slug: prod.slug,
        description: prod.description,
        categoryId,
        images: prod.images,
        variants: prod.variants,
        price: prod.price,
        stock: prod.stock,
        tags: prod.tags,
        isFeatured: prod.isFeatured,
        isActive: prod.isActive,
        seo: prod.seo,
        weight: prod.weight,
        dimensions: prod.dimensions,
        averageRating: (3.5 + Math.random() * 1.5).toFixed(1) * 1,
        reviewsCount: Math.floor(Math.random() * 50),
        salesCount: Math.floor(Math.random() * 200),
        createdAt: now,
        updatedAt: now,
      };

      await colProducts.insertOne(productDoc);
      created++;
    }

    // ── ÉTAPE 4 — Insert Gallery Items (Inspirations) ──
    console.log('\n🖼️ [3/3] Insertion des inspirations (Galerie)…');
    
    // Premium High-Res Unsplash Images for Luxury Interiors
    const luxurySalonImages = [
      'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&q=80&w=1200',
      'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&q=80&w=1200',
      'https://images.unsplash.com/photo-1787539386271-9b2b3f8b1215?auto=format&fit=crop&q=80&w=1200',
      'https://images.unsplash.com/photo-1593696140826-c58b021acf8b?auto=format&fit=crop&q=80&w=1200',
      'https://images.unsplash.com/photo-1784653548767-096fca903647?auto=format&fit=crop&q=80&w=1200'
    ];
    
    const luxuryChambreImages = [
      'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&q=80&w=1200',
      'https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&q=80&w=1200',
      'https://images.unsplash.com/photo-1554995207-c18c203602cb?auto=format&fit=crop&q=80&w=1200',
      'https://images.unsplash.com/photo-1616594039964-ae9021a400a0?auto=format&fit=crop&q=80&w=1200',
      'https://images.unsplash.com/photo-1631679706909-1844bbd07221?auto=format&fit=crop&q=80&w=1200'
    ];

    const luxuryDecoImages = [
      'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&q=80&w=1200',
      'https://images.unsplash.com/photo-1505691938895-1758d7feb511?auto=format&fit=crop&q=80&w=1200',
      'https://images.unsplash.com/photo-1490312278390-ab64016e0aa9?auto=format&fit=crop&q=80&w=1200',
      'https://images.unsplash.com/photo-1540932239986-30128078f3c5?auto=format&fit=crop&q=80&w=1200',
      'https://images.unsplash.com/photo-1772459125358-e587337c4a92?auto=format&fit=crop&q=80&w=1200'
    ];
    
    const luxuryAstucesImages = [
      'https://images.unsplash.com/photo-1484154218962-a197022b5858?auto=format&fit=crop&q=80&w=1200',
      'https://images.unsplash.com/photo-1556228453-efd6c1ff04f6?auto=format&fit=crop&q=80&w=1200',
      'https://images.unsplash.com/photo-1560185127-6ed189bf02f4?auto=format&fit=crop&q=80&w=1200',
      'https://images.unsplash.com/photo-1507089947368-19c1da9775ae?auto=format&fit=crop&q=80&w=1200'
    ];

    const galleryItems = [
      // Salon & Séjour -> mapped to 'salon'
      ...luxurySalonImages.map((url, i) => ({
        _id: new ObjectId(),
        title: `Inspiration Salon #${i + 1}`,
        type: 'image',
        url: url,
        category: 'salon',
        socialLink: 'https://instagram.com/luxury_interior_design',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })),
      // Chambre & Suite -> mapped to 'chambre'
      ...luxuryChambreImages.map((url, i) => ({
        _id: new ObjectId(),
        title: `Inspiration Chambre #${i + 1}`,
        type: 'image',
        url: url,
        category: 'chambre',
        socialLink: 'https://pinterest.com/luxury_bedroom_design',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })),
      // Art & Décoration -> mapped to 'decoration'
      ...luxuryDecoImages.map((url, i) => ({
        _id: new ObjectId(),
        title: `Objet Visuel #${i + 1}`,
        type: 'image',
        url: url,
        category: 'decoration',
        socialLink: 'https://instagram.com/luxury_interior_design',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })),
      // Conseils & Aménagement -> mapped to 'conseils'
      ...luxuryAstucesImages.map((url, i) => ({
        _id: new ObjectId(),
        title: `Astuce Aménagement #${i + 1}`,
        type: 'image',
        url: url,
        category: 'conseils',
        socialLink: 'https://pinterest.com/luxury_interior_design',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      }))
    ];
    
    await colGalleries.insertMany(galleryItems);

    // ── REPORT ──
    console.log('\n' + '═'.repeat(60));
    console.log(' ✅ SEED TERMINÉ');
    console.log('═'.repeat(60));
    console.log(`📂 Catégories : ${CATEGORIES.length} créées`);
    console.log(`🛍️ Produits : ${created} créés`);
    console.log(`🖼️ Inspirations : ${galleryItems.length} créées`);
    console.log(`🔖 Variantes par produit : ~6 variantes`);
    console.log('═'.repeat(60) + '\n');
  } catch (err) {
    console.error('\n❌ Erreur :', err && err.message ? err.message : err);
    if (err && err.stack) console.error(err.stack);
    process.exitCode = 1;
  } finally {
    try { await client.close(); } catch (_) {}
    console.log('🔌 Connexion MongoDB fermée.');
  }
}

seed();
