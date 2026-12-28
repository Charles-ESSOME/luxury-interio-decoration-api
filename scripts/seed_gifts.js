/**
 * Bascule le contenu de la boutique vers les cadeaux.
 *
 *   node scripts/seed_gifts.js              affiche ce qui serait fait, sans rien écrire
 *   node scripts/seed_gifts.js --apply      ajoute le catalogue cadeaux et masque l'ancien contenu déco
 *   node scripts/seed_gifts.js --rollback   réaffiche l'ancien contenu et masque le catalogue cadeaux
 *
 * Rien n'est supprimé : l'ancien contenu de démonstration passe en « inactif ». Relancer --apply
 * n'écrase pas les articles déjà créés, donc pas les modifications faites dans l'admin.
 * Connexion : MONGODB_URI et DB_NAME (déjà définis dans le conteneur du backend).
 */

const { MongoClient } = require('mongodb');
const { CATEGORIES, PRODUCTS, GALLERY, BLOG, photo } = require('./data/gifts');

const URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/luxury-interior';
const DB_NAME = process.env.DB_NAME || 'luxury-interior';
const MARK = 'bascule-cadeaux';

// Contenu de démonstration des anciens scripts de seed. Tout le reste est laissé tel quel.
const OLD_CATEGORY_SLUGS = [
  'tableaux-decoratifs', 'miroirs', 'horloges-murales', 'photos-decoratives', 'accessoires-deco',
  'pots-de-fleurs', 'tableaux-d-art', 'decoration-murale',
  'salon', 'luminaires', 'chambre', 'accessoires', 'bureau',
];
const OLD_GALLERY_CATEGORIES = ['salon', 'chambre', 'decoration', 'conseils', 'living-room', 'bedroom'];
const OLD_BLOG_SLUGS = ['tendances-design-2026'];
const OLD_SERVICES = ['Conseil Déco Personnalisé', 'Planification d\'Espace 3D', 'Home Staging Complet'];

const slugify = (text) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** Dates décalées d'une minute : l'ordre d'affichage alterne les catégories au lieu de les grouper. */
function interleave(products) {
  const byCategory = CATEGORIES.map((c) => products.filter((p) => p.category === c.slug));
  const out = [];
  for (let i = 0; out.length < products.length; i++) byCategory.forEach((list) => list[i] && out.push(list[i]));
  return out;
}

function toProduct(p, categoryId, createdAt) {
  const slug = slugify(p.name);
  const variants = (p.variants || []).map((v) => ({ sku: `${slug}-${slugify(v.attributes.size)}`.toUpperCase(), ...v }));
  return {
    name: p.name,
    slug,
    description: p.description,
    categoryId,
    images: [p.photo, ...(p.photos || [])].map((id, i) => ({ url: photo(id), alt: p.name, isPrimary: i === 0 })),
    variants,
    price: variants.length ? Math.min(...variants.map((v) => v.price)) : p.price,
    stock: variants.length ? variants.reduce((sum, v) => sum + v.stock, 0) : p.stock,
    tags: p.tags,
    occasions: p.occasions,
    isPersonalizable: !!p.personalizable,
    isFeatured: !!p.featured,
    isActive: true,
    // Ni avis ni ventes inventés : ces compteurs partent de zéro.
    reviewsCount: 0,
    averageRating: 0,
    salesCount: 0,
    createdAt,
    updatedAt: createdAt,
  };
}

async function main() {
  const mode = process.argv.includes('--rollback') ? 'rollback' : process.argv.includes('--apply') ? 'apply' : 'dry-run';
  const client = new MongoClient(URI);
  await client.connect();
  try {
    const db = client.db(DB_NAME);
    if (mode === 'rollback') await rollback(db);
    else await apply(db, mode === 'apply');
    if (mode === 'dry-run') console.log('\nAucune écriture. Relancez avec --apply pour appliquer.');
  } finally {
    await client.close();
  }
}

async function apply(db, write) {
  const now = new Date();

  const insertMissing = async (name, key, docs) => {
    const col = db.collection(name);
    const existing = new Set((await col.find({ [key]: { $in: docs.map((d) => d[key]) } }).toArray()).map((d) => d[key]));
    const missing = docs.filter((d) => !existing.has(d[key]));
    if (write) {
      if (missing.length) await col.insertMany(missing.map((d) => ({ ...d, seededBy: MARK })));
      // Après un --rollback, un nouvel --apply réaffiche ce que le rollback avait masqué.
      await col.updateMany({ seededBy: MARK, hiddenBy: MARK }, { $set: { isActive: true, updatedAt: now }, $unset: { hiddenBy: '' } });
    }
    console.log(`+ ${name} : ${missing.length} à ajouter, ${existing.size} déjà présents`);
  };
  const hideOld = async (name, filter) => {
    const query = { ...filter, isActive: { $ne: false }, seededBy: { $ne: MARK } };
    const count = await db.collection(name).countDocuments(query);
    if (write) await db.collection(name).updateMany(query, { $set: { isActive: false, hiddenBy: MARK, updatedAt: now } });
    console.log(`- ${name} : ${count} anciens éléments masqués`);
  };

  const oldCategories = await db.collection('categories').find({ slug: { $in: OLD_CATEGORY_SLUGS }, seededBy: { $ne: MARK } }).toArray();
  const oldIds = oldCategories.flatMap((c) => [c._id, c._id.toString()]);
  await hideOld('products', { categoryId: { $in: oldIds } });
  await hideOld('categories', { slug: { $in: OLD_CATEGORY_SLUGS } });
  await hideOld('galleryitems', { category: { $in: OLD_GALLERY_CATEGORIES } });
  await hideOld('blogposts', { slug: { $in: OLD_BLOG_SLUGS } });
  await hideOld('services', { name: { $in: OLD_SERVICES } });

  await insertMissing('categories', 'slug', CATEGORIES.map((c, i) => ({
    name: c.name, slug: c.slug, description: c.description, image: photo(c.photo), parentId: null,
    sortOrder: i + 1, isActive: true, createdAt: now, updatedAt: now,
  })));
  const ids = new Map((await db.collection('categories').find({ slug: { $in: CATEGORIES.map((c) => c.slug) } }).toArray()).map((c) => [c.slug, c._id]));
  const at = (i) => new Date(now.getTime() - i * 60000);
  await insertMissing('products', 'slug', interleave(PRODUCTS).map((p, i) => toProduct(p, ids.get(p.category), at(i))));
  await insertMissing('galleryitems', 'url', GALLERY.map((g, i) => ({
    title: g.title, type: 'image', url: photo(g.photo, 1200), category: g.category, isActive: true, createdAt: at(i), updatedAt: now,
  })));
  await insertMissing('blogposts', 'slug', BLOG.map((b, i) => ({
    title: b.title, slug: b.slug, content: b.content.trim(), excerpt: b.excerpt, author: 'LUNÉA',
    mainImage: photo(b.photo, 1200), tags: b.tags, isActive: true, views: 0, createdAt: at(i), updatedAt: now,
  })));
}

async function rollback(db) {
  for (const name of ['products', 'categories', 'galleryitems', 'blogposts', 'services']) {
    const col = db.collection(name);
    const updatedAt = new Date();
    const hidden = await col.updateMany({ seededBy: MARK, isActive: { $ne: false } }, { $set: { isActive: false, hiddenBy: MARK, updatedAt } });
    const restored = await col.updateMany(
      { seededBy: { $ne: MARK }, hiddenBy: MARK },
      { $set: { isActive: true, updatedAt }, $unset: { hiddenBy: '' } },
    );
    console.log(`${name} : ${restored.modifiedCount} anciens éléments réaffichés, ${hidden.modifiedCount} cadeaux masqués`);
  }
}

main().catch((err) => {
  console.error('❌', err.message);
  process.exitCode = 1;
});
