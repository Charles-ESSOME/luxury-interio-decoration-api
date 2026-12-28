/**
 * Catalogue cadeaux LUNÉA (démonstration) : prix, stocks et articles à remplacer par ceux du
 * client dans l'admin. Photos Unsplash (licence gratuite, usage commercial), vérifiées une par une
 * et sans marque tierce mise en avant.
 */

const photo = (id, w = 900) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;

const SV = 'saint-valentin';
const ANNIV = 'anniversaire';
const MARIAGE = 'mariage';
const NAISSANCE = 'naissance';
const MERES = 'fete-des-meres';
const FETES = 'fetes';

/** Variantes par taille : [taille, prix, stock]. */
const sizes = (...rows) => rows.map(([size, price, stock]) => ({ attributes: { size }, price, stock }));
/** Pointures au même prix. */
const pointures = (price, from, to, stock = 6) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ attributes: { size: String(from + i) }, price, stock }));

const CATEGORIES = [
  {
    name: 'Coffrets cadeaux', slug: 'coffrets-cadeaux', photo: '1608755728617-aefab37d2edd',
    description: 'Des coffrets prêts à offrir, composés avec soin et noués d\'un ruban : il ne reste plus qu\'à choisir le vôtre.',
  },
  {
    name: 'Combos & packages', slug: 'combos-cadeaux', photo: '1664849173063-8d8244ac3933',
    description: 'Plusieurs attentions réunies dans un seul package : gourmandises, bien-être et petites surprises pour un cadeau complet.',
  },
  {
    name: 'Parfums', slug: 'parfums', photo: '1705899844877-81bb0a0665c1',
    description: 'Eaux de parfum pour elle et pour lui, à offrir seules ou à glisser dans un coffret.',
  },
  {
    name: 'Tableaux personnalisés', slug: 'tableaux-personnalises', photo: '1677658990649-b50fe2cedd68',
    description: 'Une photo, des prénoms, une date : des tableaux et cadres personnalisés pour offrir un souvenir unique.',
  },
  {
    name: 'Babouches', slug: 'babouches', photo: '1632488601359-39289392092a',
    description: 'Babouches en cuir, satin et broderies colorées, pour offrir confort et élégance à la maison.',
  },
  {
    name: 'Chaussures', slug: 'chaussures', photo: '1535043934128-cf0b28d52f95',
    description: 'Escarpins, sandales, mocassins et derbies : des paires habillées pour un cadeau qui marque.',
  },
  {
    name: 'Packs friandises', slug: 'packs-friandises', photo: '1609074458316-3e282975bb1e',
    description: 'Chocolats, bonbons et douceurs en boîte cadeau, pour les gourmands petits et grands.',
  },
  {
    name: 'Bijoux & accessoires', slug: 'bijoux-accessoires', photo: '1680200256120-8ac04eb6f01d',
    description: 'Bijoux, montres et sacs présentés pour offrir, à associer à un coffret ou à un message.',
  },
];

const PRODUCTS = [
  // ── Coffrets cadeaux ──
  {
    category: 'coffrets-cadeaux', name: 'Coffret Rouge Passion', photo: '1621750819008-a1a7403d1e63', price: 25000, stock: 20, featured: true,
    occasions: [SV, ANNIV], tags: ['coffret', 'rouge', 'amour'],
    description: 'Un coffret rouge à fenêtre en forme de cœur, fermé par un ruban de satin et accompagné d\'une étiquette pour votre mot doux. Le cadeau tout trouvé pour dire « je t\'aime ».',
  },
  {
    category: 'coffrets-cadeaux', name: 'Coffret Noir Élégance', photo: '1769805222413-9422a0027c68', price: 22000, stock: 20,
    occasions: [ANNIV, SV, FETES], tags: ['coffret', 'noir', 'pour lui'],
    description: 'Une boîte noire brillante et son nœud blanc, sobre et chic. Un coffret qui convient aussi bien pour lui que pour elle, à toutes les occasions.',
  },
  {
    category: 'coffrets-cadeaux', name: 'Duo de Coffrets Prestige', photo: '1674620213535-9b2a2553ef40', price: 38000, stock: 12,
    occasions: [MARIAGE, ANNIV, FETES], tags: ['coffret', 'duo', 'couple'],
    description: 'Deux coffrets assortis, l\'un effet marbre, l\'autre noir, noués d\'un large ruban satiné. Idéal pour gâter un couple.',
  },
  {
    category: 'coffrets-cadeaux', name: 'Coffret Naissance Tendresse', photo: '1635874714425-c342060a4c58', price: 35000, stock: 15, featured: true,
    occasions: [NAISSANCE], tags: ['coffret', 'bébé', 'naissance'],
    description: 'Vêtements tout doux, linge et premières attentions réunis dans une grande boîte blanche étoilée. Un cadeau utile et tendre pour accueillir bébé.',
  },
  {
    category: 'coffrets-cadeaux', name: 'Coffret Lecture & Douceur', photo: '1769286145156-70a40fff80ec', price: 28000, stock: 15,
    occasions: [MERES, ANNIV, MARIAGE], tags: ['coffret', 'bougie', 'lecture'],
    description: 'Un livre, une bougie parfumée et un joli ruban ivoire dans un panier tressé. Une invitation à prendre du temps pour soi.',
  },
  {
    category: 'coffrets-cadeaux', name: 'Coffret Bougie Signature', photo: '1760804876257-f073f77f2bcf', price: 15000, stock: 25,
    occasions: [MERES, MARIAGE, FETES], tags: ['coffret', 'bougie', 'maison'],
    description: 'Une bougie parfumée blanche présentée dans son écrin rigide. Une attention raffinée, parfaite pour remercier ou pour une crémaillère.',
  },

  // ── Combos & packages ──
  {
    category: 'combos-cadeaux', name: 'Combo Rose Bien-être', photo: '1664849173063-8d8244ac3933', price: 32000, stock: 15, featured: true,
    occasions: [MERES, ANNIV, SV], tags: ['combo', 'package', 'bien-être'],
    description: 'Une boîte toute rose garnie d\'une tasse, de lavande, de soins et de petites gourmandises. Tout est déjà réuni : il n\'y a plus qu\'à offrir.',
  },
  {
    category: 'combos-cadeaux', name: 'Combo Cœur Fleuri', photo: '1623284060556-37e5ff559dd3', price: 30000, stock: 12, featured: true,
    occasions: [SV, MERES, ANNIV], tags: ['combo', 'fleurs', 'chocolat'],
    description: 'Des fleurs fraîches et des fraises enrobées de chocolat dans une boîte en forme de cœur. Deux cadeaux en un, à offrir le jour même.',
  },
  {
    category: 'combos-cadeaux', name: 'Combo Petit-déjeuner Surprise', photo: '1773450970904-33e29acd047e', price: 35000, stock: 10,
    occasions: [ANNIV, MERES, SV], tags: ['combo', 'gourmand', 'petit-déjeuner'],
    description: 'Une caisse en bois garnie de viennoiseries, de douceurs, d\'une boisson et de fleurs. La plus belle façon de commencer une journée de fête.',
  },
  {
    category: 'combos-cadeaux', name: 'Combo Bonne Humeur', photo: '1664849271854-26ed0d81d813', price: 27000, stock: 15,
    occasions: [ANNIV, FETES], tags: ['combo', 'tasse', 'chocolat'],
    description: 'Une tasse, un carnet, du chocolat, un thé et une petite plante dans une boîte turquoise. Un package coloré qui fait sourire dès l\'ouverture.',
  },
  {
    category: 'combos-cadeaux', name: 'Combo Cadeau des Mariés', photo: '1521478706270-f2e33c203d95', price: 45000, stock: 8, personalizable: true,
    occasions: [MARIAGE], tags: ['combo', 'mariage', 'personnalisé'],
    description: 'Deux paquets ivoire décorés de petites roses, un pour chacun des mariés, avec une carte aux prénoms du couple. Indiquez les prénoms et la date au moment de la commande.',
  },

  // ── Parfums ──
  {
    category: 'parfums', name: 'Eau de Parfum Ambre Doré', photo: '1622618991746-fe6004db3a47', featured: true,
    occasions: [SV, ANNIV, MERES], tags: ['parfum', 'pour elle', 'ambre'],
    description: 'Une senteur chaude et enveloppante aux accents d\'ambre et de vanille, dans un flacon lumineux.',
    variants: sizes(['50 ml', 25000, 15], ['100 ml', 40000, 10]),
  },
  {
    category: 'parfums', name: 'Eau de Parfum Bois Clair', photo: '1705899853374-d91c048b81d2', photos: ['1705899844877-81bb0a0665c1'],
    occasions: [ANNIV, FETES], tags: ['parfum', 'mixte', 'boisé'],
    description: 'Un parfum mixte, boisé et doux, au flacon épuré. Un choix sûr quand on hésite.',
    variants: sizes(['50 ml', 22000, 15], ['100 ml', 36000, 10]),
  },
  {
    category: 'parfums', name: 'Eau de Parfum Nuit Intense', photo: '1647507653704-bde7f2d6dbf0',
    occasions: [SV, ANNIV, FETES], tags: ['parfum', 'pour lui', 'intense'],
    description: 'Un parfum pour homme aux notes épicées et boisées, dans un flacon noir mat.',
    variants: sizes(['50 ml', 27000, 12], ['100 ml', 42000, 10]),
  },
  {
    category: 'parfums', name: 'Eau de Parfum Bleu Saphir', photo: '1608721279136-cd41b752fa41',
    occasions: [ANNIV, FETES], tags: ['parfum', 'pour lui', 'frais'],
    description: 'Une fragrance fraîche et marine dans un flacon bleu profond, pour ceux qui aiment les senteurs légères.',
    variants: sizes(['50 ml', 24000, 12], ['100 ml', 38000, 8]),
  },
  {
    category: 'parfums', name: 'Duo de Parfums Élégance', photo: '1594125311687-3b1b3eafa9f4', price: 48000, stock: 10,
    occasions: [MARIAGE, SV], tags: ['parfum', 'duo', 'couple'],
    description: 'Deux eaux de parfum aux flacons carrés assortis, à partager ou à offrir à un couple.',
  },

  // ── Tableaux personnalisés ──
  {
    category: 'tableaux-personnalises', name: 'Tableau Photo sur Toile', photo: '1677658990649-b50fe2cedd68', featured: true, personalizable: true,
    occasions: [SV, MARIAGE, NAISSANCE, MERES], tags: ['tableau', 'personnalisé', 'photo'],
    description: 'Votre plus belle photo imprimée sur toile et tendue sur châssis, prête à accrocher. Ajoutez des prénoms ou une date pour en faire un souvenir unique.',
    variants: sizes(['30 × 40 cm', 18000, 20], ['50 × 70 cm', 28000, 20], ['70 × 100 cm', 42000, 10]),
  },
  {
    category: 'tableaux-personnalises', name: 'Duo de Cadres Souvenirs', photo: '1790145901057-2f309d0260ca', price: 32000, stock: 15, personalizable: true,
    occasions: [MARIAGE, ANNIV, SV], tags: ['tableau', 'cadre', 'personnalisé'],
    description: 'Deux grands cadres assortis pour raconter un voyage, une rencontre ou une belle journée, avec vos photos et votre légende.',
  },
  {
    category: 'tableaux-personnalises', name: 'Mur de Souvenirs Photo', photo: '1778225242712-26889373ea6e', price: 24000, stock: 15, personalizable: true,
    occasions: [ANNIV, MARIAGE, FETES], tags: ['photos', 'personnalisé', 'souvenirs'],
    description: 'Un ensemble de tirages photo de plusieurs formats à composer librement sur un mur. Un cadeau plein de souvenirs pour un anniversaire marquant.',
  },
  {
    category: 'tableaux-personnalises', name: 'Cadre Blanc Prénom & Date', photo: '1551373884-8a0750074df7', price: 14000, stock: 25, personalizable: true,
    occasions: [NAISSANCE, MARIAGE, ANNIV], tags: ['cadre', 'prénom', 'personnalisé'],
    description: 'Un cadre blanc intemporel pour y faire figurer un prénom, une date ou quelques mots. Parfait pour une naissance ou un mariage.',
  },
  {
    category: 'tableaux-personnalises', name: 'Quatuor de Tableaux Bohème', photo: '1638430323177-8cb2d1febb0c', price: 36000, stock: 10,
    occasions: [MARIAGE, FETES], tags: ['tableau', 'bohème', 'maison'],
    description: 'Quatre toiles assorties aux tons terracotta et vert, pour offrir un mur plein de douceur à de jeunes mariés.',
  },

  // ── Babouches ──
  {
    category: 'babouches', name: 'Babouches Satin Royal', photo: '1593268210647-a6e1318535ff', featured: true,
    occasions: [MERES, MARIAGE, FETES], tags: ['babouches', 'satin', 'pour elle'],
    description: 'Des babouches en satin aux reflets chatoyants, du bordeaux à l\'or. L\'élégance à la maison comme aux soirées de fête.',
    variants: pointures(15000, 37, 42),
  },
  {
    category: 'babouches', name: 'Babouches Brodées Losange', photo: '1603204706569-b807e6abb4ea',
    occasions: [ANNIV, MERES], tags: ['babouches', 'brodées', 'coloré'],
    description: 'Un cuir vif brodé de motifs losanges, pour offrir de la couleur et du savoir-faire artisanal.',
    variants: pointures(16500, 37, 42),
  },
  {
    category: 'babouches', name: 'Babouches Cuir Souple', photo: '1775127730412-e9059cb8cc9e',
    occasions: [ANNIV, FETES], tags: ['babouches', 'cuir', 'mixte'],
    description: 'Un cuir souple cousu main et une forme arrondie très confortable, pour lui comme pour elle.',
    variants: pointures(18000, 37, 44),
  },
  {
    category: 'babouches', name: 'Babouches Paillettes & Pompon', photo: '1761416182630-9a5a974e3fca',
    occasions: [ANNIV, MERES, FETES], tags: ['babouches', 'paillettes', 'pour elle'],
    description: 'Des babouches pailletées ou ornées d\'un pompon, dans des couleurs joyeuses. Un petit cadeau qui fait toujours plaisir.',
    variants: pointures(14000, 36, 41),
  },

  // ── Chaussures ──
  {
    category: 'chaussures', name: 'Escarpins Ivoire', photo: '1535043934128-cf0b28d52f95',
    occasions: [MARIAGE, ANNIV], tags: ['chaussures', 'pour elle', 'escarpins'],
    description: 'Des escarpins pointus ivoire à talon fin, parfaits pour une cérémonie ou une belle soirée.',
    variants: pointures(35000, 36, 41, 4),
  },
  {
    category: 'chaussures', name: 'Sandales Nude à Nœud', photo: '1590099033615-be195f8d575c',
    occasions: [ANNIV, SV, MERES], tags: ['chaussures', 'pour elle', 'sandales'],
    description: 'Des sandales à talon couleur nude, ornées d\'un nœud délicat, qui vont avec toutes les tenues.',
    variants: pointures(32000, 36, 41, 4),
  },
  {
    category: 'chaussures', name: 'Sandales Rouge Soirée', photo: '1613987876445-fcb353cd8e27',
    occasions: [SV, ANNIV], tags: ['chaussures', 'pour elle', 'rouge'],
    description: 'Des sandales rouges à fines lanières et talon haut, pour une Saint-Valentin mémorable.',
    variants: pointures(34000, 36, 41, 4),
  },
  {
    category: 'chaussures', name: 'Mocassins Bordeaux', photo: '1675947258177-aa8120ddefa3', featured: true,
    occasions: [ANNIV, FETES], tags: ['chaussures', 'pour lui', 'mocassins'],
    description: 'Des mocassins en cuir grainé bordeaux, aussi à l\'aise au bureau qu\'en sortie. Un classique à offrir.',
    variants: pointures(38000, 40, 45, 4),
  },
  {
    category: 'chaussures', name: 'Derbies Brogue Marron', photo: '1777987601431-8d27d2039cc4',
    occasions: [MARIAGE, ANNIV], tags: ['chaussures', 'pour lui', 'cuir'],
    description: 'Des derbies en cuir marron à perforations brogue, pour un marié ou un homme qui aime les belles chaussures.',
    variants: pointures(42000, 40, 45, 4),
  },

  // ── Packs friandises ──
  {
    category: 'packs-friandises', name: 'Coffret Chocolats Écrin Rouge', photo: '1609074458316-3e282975bb1e', price: 18000, stock: 25, featured: true,
    occasions: [SV, FETES, MERES], tags: ['chocolat', 'coffret', 'gourmand'],
    description: 'Un grand écrin rouge garni de chocolats fins, de fruits secs et d\'orangettes. La boîte que l\'on garde au centre de la table.',
  },
  {
    category: 'packs-friandises', name: 'Boîte Cœurs en Chocolat', photo: '1707248591940-00f46b60a55d', price: 9500, stock: 40,
    occasions: [SV], tags: ['chocolat', 'cœur', 'amour'],
    description: 'Une boîte rouge en forme de cœur remplie de petits cœurs en chocolat. Simple, tendre et gourmand.',
  },
  {
    category: 'packs-friandises', name: 'Pack Bonbons Oursons', photo: '1582058091505-f87a2e55a40f', price: 6000, stock: 50,
    occasions: [ANNIV, FETES], tags: ['bonbons', 'enfants', 'anniversaire'],
    description: 'Un pack d\'oursons gélifiés multicolores pour les goûters d\'anniversaire et les petits invités.',
  },
  {
    category: 'packs-friandises', name: 'Pack Fête Multicolore', photo: '1766997245402-e28a6021ff91', price: 8500, stock: 40,
    occasions: [ANNIV, FETES, NAISSANCE], tags: ['bonbons', 'assortiment', 'fête'],
    description: 'Un grand assortiment de bonbons durs, tendres et enrobés, pour garnir une table de fête ou des sachets à offrir.',
  },
  {
    category: 'packs-friandises', name: 'Pochon Gourmand à Partager', photo: '1777196582906-81a99c692de2', price: 12000, stock: 30,
    occasions: [FETES, ANNIV], tags: ['chocolat', 'pochon', 'famille'],
    description: 'Un pochon en tissu réutilisable garni de papillotes et de chocolats assortis, à partager en famille.',
  },

  // ── Bijoux & accessoires ──
  {
    category: 'bijoux-accessoires', name: 'Collier Pampilles en Écrin', photo: '1680200256120-8ac04eb6f01d', price: 20000, stock: 15,
    occasions: [SV, ANNIV, MERES], tags: ['bijou', 'collier', 'pour elle'],
    description: 'Un collier fin à pampilles, présenté dans son écrin. Il s\'offre tel quel, sans emballage à prévoir.',
  },
  {
    category: 'bijoux-accessoires', name: 'Bracelet Maille Dorée', photo: '1602173574767-37ac01994b2a', price: 16000, stock: 20,
    occasions: [SV, ANNIV, MERES], tags: ['bijou', 'bracelet', 'doré'],
    description: 'Un bracelet à grosses mailles dorées, facile à porter tous les jours comme en soirée.',
  },
  {
    category: 'bijoux-accessoires', name: 'Montre Noire en Coffret', photo: '1548907228-419a3f3d11d0', price: 45000, stock: 10,
    occasions: [SV, ANNIV, MARIAGE], tags: ['montre', 'pour lui', 'coffret'],
    description: 'Une montre chronographe entièrement noire, livrée dans sa boîte. Le cadeau qui accompagne chaque instant.',
  },
  {
    category: 'bijoux-accessoires', name: 'Coffret à Bijoux Matelassé', photo: '1780745167657-9144974347c4', price: 26000, stock: 12,
    occasions: [MERES, MARIAGE, ANNIV], tags: ['bijou', 'rangement', 'pour elle'],
    description: 'Un coffret à bijoux cognac au couvercle matelassé, avec tiroirs et fermoir doré.',
  },
  {
    category: 'bijoux-accessoires', name: 'Sac Cabas Tressé Cognac', photo: '1598532163257-ae3c6b2524b6', price: 40000, stock: 10,
    occasions: [ANNIV, MERES, FETES], tags: ['sac', 'pour elle', 'cognac'],
    description: 'Un grand sac tressé couleur cognac avec chaîne dorée, à la fois pratique et élégant.',
  },
];

const GALLERY = [
  { title: 'Un bouquet pour dire « je t\'aime »', category: SV, photo: '1739292774721-5af6b22d3ba6' },
  { title: 'Coffret rouge et pluie de cœurs', category: SV, photo: '1641933002513-880c86d110e5' },
  { title: 'Bouquet rond de roses rouges', category: SV, photo: '1548094967-e25a127d1f6d' },
  { title: 'Ruban doré et confettis', category: ANNIV, photo: '1549465220-1a8b9238cd48' },
  { title: 'Ballons de fête', category: ANNIV, photo: '1583875762487-5f8f7c718d14' },
  { title: 'Pyramide de cupcakes', category: ANNIV, photo: '1578922794704-7bdd46f70ce0' },
  { title: 'Paquets fleuris pour les mariés', category: MARIAGE, photo: '1521478706270-f2e33c203d95' },
  { title: 'L\'élégance d\'un nœud de satin', category: MARIAGE, photo: '1592903297149-37fb25202dfa' },
  { title: 'Premiers petits chaussons', category: NAISSANCE, photo: '1602685365252-c13f549f1f5f' },
  { title: 'Paquet rose pour bébé', category: NAISSANCE, photo: '1646182504834-712de7bdef30' },
  { title: 'Roses tendres pour maman', category: MERES, photo: '1608027790251-5e0c80d043d9' },
  { title: 'Cadeaux au pied du sapin', category: FETES, photo: '1513885535751-8b9238bd345a' },
  { title: 'Papier kraft et ruban rouge', category: 'idees', photo: '1758874089799-2ab9dafc10ef' },
  { title: 'Emballage nature et bouquet', category: 'idees', photo: '1707944145479-12755f0434d8' },
];

const BLOG = [
  {
    title: 'Saint-Valentin : 6 idées de cadeaux pour elle et pour lui',
    slug: 'idees-cadeaux-saint-valentin',
    photo: '1641933002513-880c86d110e5',
    excerpt: 'Coffret, parfum, tableau personnalisé ou combo gourmand : nos idées pour une Saint-Valentin qui vous ressemble.',
    tags: ['Saint-Valentin', 'idées cadeaux'],
    content: `
<p>Le plus beau cadeau de Saint-Valentin est celui qui montre que vous avez pensé à l'autre. Voici six pistes, selon la personne à qui vous l'offrez.</p>
<h2>Pour elle</h2>
<ul>
<li><strong>Un combo fleurs et chocolats</strong> : deux attentions en une, à offrir le jour même.</li>
<li><strong>Un bijou dans son écrin</strong> : un collier ou un bracelet se porte longtemps après le 14 février.</li>
<li><strong>Un parfum</strong> : choisissez une famille de senteurs qu'elle porte déjà (florale, ambrée, boisée).</li>
</ul>
<h2>Pour lui</h2>
<ul>
<li><strong>Une montre</strong> : un classique qui accompagne le quotidien.</li>
<li><strong>Des mocassins en cuir</strong> : vérifiez discrètement sa pointure avant de commander.</li>
<li><strong>Un parfum boisé ou épicé</strong> : à compléter avec un petit pack de chocolats.</li>
</ul>
<h2>Le détail qui touche</h2>
<p>Un tableau avec votre photo, vos prénoms et la date de votre rencontre transforme un cadeau en souvenir. Pensez à commander quelques jours à l'avance : un article personnalisé demande un temps de préparation.</p>`,
  },
  {
    title: 'Cadeau de mariage : comment bien choisir ?',
    slug: 'choisir-cadeau-de-mariage',
    photo: '1521478706270-f2e33c203d95',
    excerpt: 'Budget, goûts du couple, personnalisation : les bonnes questions à se poser avant d\'offrir un cadeau de mariage.',
    tags: ['mariage', 'conseils'],
    content: `
<p>Offrir un cadeau de mariage, c'est participer au début d'une histoire. Trois questions simples aident à ne pas se tromper.</p>
<h2>1. Quel est votre lien avec les mariés ?</h2>
<p>Pour un collègue, un coffret bougie ou un duo de parfums suffit. Pour un proche, tournez-vous vers un cadeau qui reste, comme un tableau personnalisé.</p>
<h2>2. Seul ou à plusieurs ?</h2>
<p>En vous regroupant entre amis, vous pouvez composer un package plus complet : un coffret, un tableau et une attention pour chacun des mariés.</p>
<h2>3. Que garderont-ils dans dix ans ?</h2>
<p>Un cadre avec leurs prénoms et la date du mariage traverse les années. Vérifiez bien l'orthographe des prénoms avant de valider la commande.</p>`,
  },
  {
    title: 'Anniversaire : composer un cadeau selon son budget',
    slug: 'cadeau-anniversaire-selon-budget',
    photo: '1549465220-1a8b9238cd48',
    excerpt: 'De la petite attention au grand coffret, nos idées de cadeaux d\'anniversaire classées par budget.',
    tags: ['anniversaire', 'budget'],
    content: `
<p>Un anniversaire réussi ne dépend pas du montant dépensé. Voici comment composer un cadeau cohérent, quel que soit votre budget.</p>
<h2>Moins de 15 000 FCFA</h2>
<p>Misez sur la gourmandise : un pack de bonbons pour un enfant, une boîte de chocolats pour un adulte, avec un mot écrit de votre main.</p>
<h2>De 15 000 à 30 000 FCFA</h2>
<p>C'est le budget idéal pour une paire de babouches, un parfum en 50 ml, un bracelet ou un coffret prêt à offrir.</p>
<h2>Plus de 30 000 FCFA</h2>
<p>Choisissez un combo complet, une montre, un sac ou un grand tableau photo. Pour un anniversaire marquant, le tableau personnalisé reste une valeur sûre.</p>`,
  },
];

module.exports = { CATEGORIES, PRODUCTS, GALLERY, BLOG, photo };
