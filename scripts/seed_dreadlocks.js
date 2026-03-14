/**
 * ============================================================
 * DREAD-LOCKS BY CM² — Script de mise à jour MongoDB
 * ============================================================
 *
 * Usage :
 *   npm run seed:dreadlocks
 *   (ou) node scripts/seed_dreadlocks.js
 *
 * Variables d'environnement (.env) :
 *   MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/dreadlocks
 *   DB_NAME=dreadlocks
 *   UNSPLASH_ACCESS_KEY=votre_cle_unsplash
 *   PEXELS_API_KEY=votre_cle_pexels
 *   EXCEL_FILE=./Catalogue_DreadLocks_CM2_Saisie_Client.xlsx
 *   CSV_FILE=./dreadlocks_products.csv
 *
 * Comportement :
 *   1. Lit le fichier Excel client (onglets Produits, Variantes, Catégories)
 *      → Fallback automatique sur le CSV original si Excel absent
 *   2. Crée/met à jour les catégories (upsert par slug)
 *   3. Génère les SKU : Initiales+T+taille-couleur (ex: MDNT10-1B/33/27)
 *   4. Recherche une image web (Unsplash → Pexels → placeholder) pour
 *      les produits sans image valide
 *   5. Upsert des produits (ne supprime aucune donnée existante)
 * ============================================================
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const { MongoClient, ObjectId } = require('mongodb');
const XLSX = require('xlsx');
const https = require('https');
const http = require('http');

// ── Config ────────────────────────────────────────────────────
const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/dreadlocks';
const DB_NAME = process.env.DB_NAME || 'dreadlocks';
// Chemin EXCEL fixe par défaut: fichier à la racine du dossier backend
const EXCEL_FILE = process.env.EXCEL_FILE || path.resolve(__dirname, '..', 'Catalogue_DreadLocks_CM2_Saisie_Client.xlsx');
// CSV conservé mais non utilisé si Excel est attendu
const CSV_FILE = process.env.CSV_FILE || path.resolve(__dirname, '..', 'dreadlocks_products.csv');
const UNSPLASH_KEY = process.env.UNSPLASH_ACCESS_KEY || '';
const PEXELS_KEY = process.env.PEXELS_API_KEY || '';

// ══════════════════════════════════════════════════════════════
// HELPERS
// ══════════════════════════════════════════════════════════════

/** Slugify : "Mèches Naturelles" → "meches-naturelles" */
function slugify(text) {
  return text
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Initiales du nom produit (max 4, sans mots vides).
 * "Mèches Dreadlocks Naturelles" → "MDN"
 * "Extensions Locks Synthétiques Noires"→ "ELSN"
 * "Shampoing Locks Détox Bio" → "SLD"
 */
const STOP_WORDS = new Set([
  'bio', 'les', 'des', 'par', 'pour', 'et', 'en', 'de', 'du', 'la', 'le', 'avec',
  'au', 'aux', 'un', 'une', 'set', 'kit', 'lot', 'pack', 'pro', 'mini', 'grand', 'petit',
]);

function productInitials(name) {
  return name
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z\s]/g, ' ')
    .toLowerCase().split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w))
    .slice(0, 4)
    .map((w) => w[0].toUpperCase())
    .join('');
}

/**
 * Génère le SKU selon la convention :
 * Initiales + T + taille_numérique[+unité] + - + code_couleur
 *
 * Exemples :
 * "Mèches Dreadlocks Naturelles" | "10\"" | "3 Tons — Ombré 1B/33/27" → MDNT10-1B/33/27
 * "Mèches Dreadlocks Naturelles" | "16\"" | "1 Ton — Naturel (1B)" → MDNT16-1B
 * "Shampoing Locks Détox Bio" | "500 ml"| "Standard" → SLDT500ML-STANDARD
 * "Bonnet Satin Locks" | "M/L" | "Noir" → BSLT-NOIR
 */
function generateSKU(productName, size, color) {
  const initials = productInitials(productName);

  // ── Code taille ──────────────────────────────────────────
  let sizeCode = '';
  if (size && String(size).trim()) {
    const numMatch = String(size).match(/(\d+(?:[.,]\d+)?)/);
    if (numMatch) {
      sizeCode = numMatch[1].replace(',', '.');
      // Ajouter unité si ce n'est pas des pouces (") ni des sets
      const sizeLower = String(size).toLowerCase();
      if (!String(size).includes('"') && !sizeLower.includes('pièce') && !String(size).includes('/') && !sizeLower.includes('universel')) {
        const unitMatch = String(size).match(/\b(ml|ML|[lLgG])\b/);
        if (unitMatch) sizeCode += String(unitMatch[1]).toUpperCase().slice(0, 2);
      }
    }
  }

  // ── Code couleur ─────────────────────────────────────────
  let colorCode = '';
  if (color && String(color).trim()) {
    const s = String(color);
    // 1. Code entre parenthèses : "Naturel (1B)" → "1B"
    const parenMatch = s.match(/\(([^)]+)\)/);
    if (parenMatch) {
      colorCode = parenMatch[1];
    } else {
      // 2. Code après "—" : "2 Tons — Ombré 1B/30" → "1B/30"
      const dashMatch = s.match(/—\s*(?:[A-Za-zÀ-ÿ]+\s+)*([1-9][A-Z0-9/]+)/i);
      if (dashMatch) {
        colorCode = dashMatch[1];
      } else {
        // 3. Fallback : premier mot significatif normalisé
        colorCode = s
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-zA-Z0-9 ]/g, ' ').trim()
          .split(/\s+/)[0] || 'DEF';
      }
    }
  }
  colorCode = String(colorCode).replace(/[^\w/]/g, '').toUpperCase().slice(0, 15);

  const sizePart = sizeCode ? `T${sizeCode}` : 'T';
  return `${initials}${sizePart}-${colorCode || 'STD'}`;
}

/** Requête HTTP/HTTPS simple */
function httpGet(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    const req = lib.get(url, { headers: { 'User-Agent': 'DreadLocksCM2/1.0', ...headers } }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode || 0, body: data }));
    });
    req.on('error', reject);
  });
}

/**
 * Recherche une image produit via Unsplash → Pexels → placeholder.
 * Retourne une URL valide dans tous les cas.
 */
async function searchProductImage(productName) {
  const query = encodeURIComponent(`${productName} dreadlocks hair`);

  // 1. Unsplash
  if (UNSPLASH_KEY) {
    try {
      const url = `https://api.unsplash.com/search/photos?query=${query}&per_page=1&orientation=squarish`;
      const res = await httpGet(url, { Authorization: `Client-ID ${UNSPLASH_KEY}` });
      if (res.status === 200) {
        const data = JSON.parse(res.body);
        if (data.results && data.results.length > 0) {
          const img = data.results[0].urls.regular;
          console.log(`📸 Unsplash → ${img.substring(0, 70)}…`);
          return img;
        }
      }
    } catch (e) {
      console.warn(`⚠️ Unsplash: ${e.message}`);
    }
  }

  // 2. Pexels
  if (PEXELS_KEY) {
    try {
      const url = `https://api.pexels.com/v1/search?query=${query}&per_page=1`;
      const res = await httpGet(url, { Authorization: PEXELS_KEY });
      if (res.status === 200) {
        const data = JSON.parse(res.body);
        if (data.photos && data.photos.length > 0) {
          const img = data.photos[0].src.large;
          console.log(`📸 Pexels → ${img.substring(0, 70)}…`);
          return img;
        }
      }
    } catch (e) {
      console.warn(`⚠️ Pexels: ${e.message}`);
    }
  }

  // 3. Placeholder
  console.warn('⚠️ Aucune API image configurée → placeholder');
  return `https://via.placeholder.com/600x600/4A5240/FFFFFF?text=${encodeURIComponent(String(productName).substring(0, 20))}`;
}

/**
 * Récupère jusqu'à n images pertinentes (URLs) pour un produit, sans doublons.
 * Tente d'abord Unsplash puis Pexels. Si insuffisant, complète par placeholders.
 */
async function fetchProductImages(productName, max = 3) {
  const urls = new Set();
  const query = encodeURIComponent(`${productName} dreadlocks hair product`);

  // Unsplash (jusqu'à max images)
  if (UNSPLASH_KEY && urls.size < max) {
    try {
      const per = Math.max(max, 3);
      const url = `https://api.unsplash.com/search/photos?query=${query}&per_page=${per}&orientation=squarish`;
      const res = await httpGet(url, { Authorization: `Client-ID ${UNSPLASH_KEY}` });
      if (res.status === 200) {
        const data = JSON.parse(res.body);
        (data.results || []).forEach((r) => {
          if (r && r.urls && r.urls.regular && urls.size < max) urls.add(r.urls.regular);
        });
      }
      if (urls.size > 0) console.log(`📸 Unsplash +${urls.size} image(s)`);
    } catch (e) {
      console.warn(`⚠️ Unsplash multi: ${e.message}`);
    }
  }

  // Pexels (complément)
  if (PEXELS_KEY && urls.size < max) {
    try {
      const per = Math.max(max - urls.size, 2);
      const url = `https://api.pexels.com/v1/search?query=${query}&per_page=${per}`;
      const res = await httpGet(url, { Authorization: PEXELS_KEY });
      if (res.status === 200) {
        const data = JSON.parse(res.body);
        (data.photos || []).forEach((p) => {
          const src = p && p.src && (p.src.large2x || p.src.large || p.src.medium);
          if (src && urls.size < max) urls.add(src);
        });
      }
      if (urls.size > 0) console.log(`📸 Pexels complété → total ${urls.size}`);
    } catch (e) {
      console.warn(`⚠️ Pexels multi: ${e.message}`);
    }
  }

  // Placeholders si insuffisant
  while (urls.size < max) {
    const label = `${String(productName).substring(0, 20)}+${urls.size + 1}`;
    urls.add(`https://via.placeholder.com/600x600/4A5240/FFFFFF?text=${encodeURIComponent(label)}`);
  }

  return Array.from(urls);
}

/** Vérifie si une URL d'image est utilisable (distante et propre) */
function isValidImageUrl(url) {
  if (!url || !String(url).trim()) return false;
  if (String(url).startsWith('assets/')) return false;
  if (String(url).startsWith('📷') || String(url).startsWith('⚠️')) return false;
  return String(url).startsWith('http://') || String(url).startsWith('https://');
}

// ══════════════════════════════════════════════════════════════
// LECTURE EXCEL
// ══════════════════════════════════════════════════════════════
function readExcel(filePath) {
  console.log(`\n📂 Lecture Excel : ${filePath}`);
  const wb = XLSX.readFile(filePath);

  // ── Catégories ────────────────────────────────────────────
  const wsCat = wb.Sheets['🔖 Catégories'];
  const rawCat = wsCat ? XLSX.utils.sheet_to_json(wsCat, { defval: '', header: 1 }) : [];
  const catHdr = rawCat.findIndex((r) => String(r[0] || '').replace(/★/g, '').trim().toLowerCase().startsWith('nom'));
  const categories = [];
  for (let i = catHdr + 1; i < rawCat.length; i++) {
    const r = rawCat[i] || [];
    const name = String(r[0] || '').replace(/★/g, '').trim();
    if (!name) continue;
    categories.push({
      name,
      description: String(r[1] || '').trim(),
      parentName: String(r[2] || '').trim(),
      sortOrder: parseInt(r[3]) || (i - catHdr),
      isActive: String(r[4] || 'OUI').toUpperCase() !== 'NON',
    });
  }

  // ── Produits ──────────────────────────────────────────────
  const wsProd = wb.Sheets['🛍️ Produits'];
  const rawProd = wsProd ? XLSX.utils.sheet_to_json(wsProd, { defval: '', header: 1 }) : [];
  const prodHdr = rawProd.findIndex((r) => String(r[1] || '').toLowerCase().includes('nom'));
  const products = [];
  for (let i = prodHdr + 1; i < rawProd.length; i++) {
    const r = rawProd[i] || [];
    const num = String(r[0] || '').trim();
    const name = String(r[1] || '').trim();
    if (!name || !num || isNaN(parseInt(num))) continue;
    products.push({
      name,
      categoryName: String(r[2] || '').trim(),
      description: String(r[3] || '').trim(),
      price: parseFloat(String(r[4] || '0').replace(/[^\d.]/g, '')) || 0,
      stock: parseInt(String(r[5] || '0').replace(/[^\d]/g, '')) || 0,
      weight: parseInt(String(r[6] || '0').replace(/[^\d]/g, '')) || 0,
      isFeatured: String(r[7] || 'NON').toUpperCase() === 'OUI',
      isActive: String(r[8] || 'OUI').toUpperCase() !== 'NON',
      tags: String(r[9] || '').split(',').map((t) => t.trim()).filter(Boolean),
      seoDescription: String(r[10] || '').trim(),
    });
  }

  // ── Variantes ─────────────────────────────────────────────
  const wsVar = wb.Sheets['🎨 Variantes & Prix'];
  const rawVar = wsVar ? XLSX.utils.sheet_to_json(wsVar, { defval: '', header: 1 }) : [];
  const varHdr = rawVar.findIndex((r) => String(r[0] || '').toLowerCase().includes('nom'));
  const variantsByProduct = {};
  let lastProd = '';
  for (let i = varHdr + 1; i < rawVar.length; i++) {
    const r = rawVar[i] || [];
    const cell0 = String(r[0] || '').trim();
    const color = String(r[2] || '').trim();
    const size = String(r[3] || '').trim();
    const price = parseFloat(String(r[4] || '0').replace(/[^\d.]/g, '')) || 0;
    const stock = parseInt(String(r[5] || '0').replace(/[^\d]/g, '')) || 0;
    const weight = parseInt(String(r[6] || '0').replace(/[^\d]/g, '')) || 0;

    if (cell0 && !cell0.startsWith('↳') && !cell0.includes('Aucune')) lastProd = cell0;
    if (!lastProd || color.includes('Aucune') || (!price && !stock)) continue;
    if (!variantsByProduct[lastProd]) variantsByProduct[lastProd] = [];
    variantsByProduct[lastProd].push({ color, size, price, stock, weight });
  }

  // ── Images ────────────────────────────────────────────────
  const wsImg = wb.Sheets['🖼️ Images'];
  const rawImg = wsImg ? XLSX.utils.sheet_to_json(wsImg, { defval: '', header: 1 }) : [];
  const imgHdr = rawImg.findIndex((r) => String(r[0] || '').toLowerCase().includes('nom'));
  const imagesByProduct = {};
  for (let i = imgHdr + 1; i < rawImg.length; i++) {
    const r = rawImg[i] || [];
    const name = String(r[0] || '').trim();
    if (!name) continue;
    const alt = String(r[5] || name).trim();
    const imgs = [
      { url: String(r[1] || '').trim(), alt, isPrimary: true },
      { url: String(r[2] || '').trim(), alt, isPrimary: false },
      { url: String(r[3] || '').trim(), alt, isPrimary: false },
      { url: String(r[4] || '').trim(), alt, isPrimary: false },
    ].filter((img) => img.url);
    imagesByProduct[name] = imgs;
  }

  console.log(`✅ ${categories.length} catégories | ${products.length} produits | ${Object.keys(variantsByProduct).length} avec variantes`);
  return { categories, products, variantsByProduct, imagesByProduct };
}

// ══════════════════════════════════════════════════════════════
// FALLBACK CSV (si Excel absent)
// ══════════════════════════════════════════════════════════════
// Fallback CSV conservé pour éventuelle utilisation future mais non appelé par défaut
async function readCSVFallback() {
  const fs = require('fs');
  const csv = require('csv-parse/sync');
  console.log(`📂 Fallback CSV : ${CSV_FILE}`);
  const rows = csv.parse(fs.readFileSync(CSV_FILE, 'utf8'), { columns: true, skip_empty_lines: true });

  const CAT_RULES = [
    { cat: 'Extensions Dreadlocks', kws: ['mèches', 'extensions', 'locks synth', 'poivre', 'ombré', 'roux'] },
    { cat: 'Soins & Shampooings', kws: ['shampoing', 'cire', 'spray', 'kit entretien'] },
    { cat: 'Huiles Capillaires', kws: ['huile'] },
    { cat: 'Accessoires & Bijoux', kws: ['perles', 'bijoux', 'bonnet', 'bague'] },
    { cat: 'Outils & Crochets', kws: ['crochet'] },
    { cat: 'Kits & Coffrets', kws: ['kit'] },
  ];

  const deduceCategory = (name) => {
    const nl = String(name).toLowerCase();
    const found = CAT_RULES.find((r) => r.kws.some((k) => nl.includes(k)));
    return (found && found.cat) || 'Produits';
  };

  // Dédupliquer : garder le produit avec le plus de variantes
  const seen = {};
  for (const p of rows) {
    const n = String(p.name || '').trim();
    const nv = Array.from({ length: 11 }, (_, i) => p[`variants[${i}].sku`] || '').filter(Boolean).length;
    const prev = seen[n];
    const pv = prev ? Array.from({ length: 11 }, (_, i) => prev[`variants[${i}].sku`] || '').filter(Boolean).length : -1;
    if (nv > pv) seen[n] = p;
  }

  const products = Object.values(seen).map((p) => ({
    name: String(p.name || '').trim(),
    categoryName: deduceCategory(p.name),
    description: p.description || '',
    price: parseFloat(p.price) || 0,
    stock: parseInt(p.stock) || 0,
    weight: parseInt(p['variants[0].weight']) || 0,
    isFeatured: String(p.isFeatured) === 'true',
    isActive: String(p.isActive) !== 'false',
    tags: Array.from({ length: 6 }, (_, i) => p[`tags[${i}]`] || '').filter(Boolean),
    seoDescription: p['seo.description'] || '',
  }));

  const variantsByProduct = {};
  for (const p of Object.values(seen)) {
    const vars = [];
    for (let i = 0; i < 11; i++) {
      if (!p[`variants[${i}].sku`]) continue;
      vars.push({
        color: p[`variants[${i}].attributes.color`] || '',
        size: p[`variants[${i}].attributes.size`] || '',
        price: parseFloat(p[`variants[${i}].price`]) || 0,
        stock: parseInt(p[`variants[${i}].stock`]) || 0,
        weight: parseInt(p[`variants[${i}].weight`]) || 0,
      });
    }
    if (vars.length) variantsByProduct[String(p.name || '').trim()] = vars;
  }

  const imagesByProduct = {};
  for (const p of Object.values(seen)) {
    const imgs = [];
    for (let i = 0; i < 4; i++) {
      const url = p[`images[${i}].url`] || '';
      const alt = p[`images[${i}].alt`] || p.name;
      if (url) imgs.push({ url, alt, isPrimary: i === 0 });
    }
    imagesByProduct[String(p.name || '').trim()] = imgs;
  }

  const categories = CAT_RULES.map(({ cat }, idx) => ({
    name: cat,
    description: '',
    parentName: '',
    sortOrder: idx + 1,
    isActive: true,
  }));

  return { categories, products, variantsByProduct, imagesByProduct };
}

// ══════════════════════════════════════════════════════════════
// SEED PRINCIPAL
// ════════════════════════════════���═════════════════════════════
async function seed() {
  const client = new MongoClient(MONGO_URI);
  try {
    console.log('\n' + '═'.repeat(60));
    console.log(' DREAD-LOCKS BY CM² — Import MongoDB');
    console.log('═'.repeat(60));

    console.log('\n🔌 Connexion MongoDB…');
    await client.connect();
    const db = client.db(DB_NAME);
    console.log(`✅ Connecté à "${DB_NAME}"`);

    const colCategories = db.collection('categories');
    const colProducts = db.collection('products');

    // ──────────────────────────────────────────────────────
    // ÉTAPE 1 — Lire la source de données
    // ──────────────────────────────────────────────────────
    const fs = require('fs');
    let data;
    if (fs.existsSync(EXCEL_FILE)) {
      data = readExcel(EXCEL_FILE);
    } else {
      // Ne plus faire de fallback CSV: Excel exigé
      throw new Error(`Fichier Excel introuvable: ${EXCEL_FILE}. Placez "Catalogue_DreadLocks_CM2_Saisie_Client.xlsx" à la racine du dossier backend/ ou définissez EXCEL_FILE dans .env`);
    }

    const { categories, products, variantsByProduct, imagesByProduct } = data;

    // ──────────────────────────────────────────────────────
    // ÉTAPE 2 — Upsert Catégories
    // ──────────────────────────────────────────────────────
    console.log('\n📂 [1/3] Catégories…');
    const categoryMap = {}; // nom → ObjectId

    for (const cat of categories) {
      const slug = slugify(cat.name);
      const now = new Date();
      const setDoc = {
        name: cat.name,
        slug,
        description: cat.description || `${cat.name} — Dread-Locks by CM²`,
        sortOrder: cat.sortOrder,
        isActive: cat.isActive,
        updatedAt: now,
      };

      // Résolution parentId
      if (cat.parentName && categoryMap[cat.parentName]) {
        setDoc.parentId = categoryMap[cat.parentName];
      }

      const result = await colCategories.findOneAndUpdate(
        { slug },
        { $set: setDoc, $setOnInsert: { _id: new ObjectId(), createdAt: now } },
        { upsert: true, returnDocument: 'after' }
      );

      const id = (result && (result.value ? result.value._id : result._id)) || (await colCategories.findOne({ slug }))._id;
      categoryMap[cat.name] = id;
      console.log(`✅ "${cat.name}" (${slug}) → ${id}`);
    }

    // ──────────────────────────────────────────────────────
    // ÉTAPE 3 — Upsert Produits
    // ──────────────────────────────────────────────────────
    console.log('\n🛍️ [2/3] Produits…');
    let created = 0,
      updated = 0,
      imgFetched = 0;

    for (const prod of products) {
      console.log(`\n ▶ "${prod.name}"`);
      const slug = slugify(prod.name);
      const now = new Date();

      // ── Catégorie ────────────────────────────────────────
      let categoryId = categoryMap[prod.categoryName] || null;
      if (!categoryId && prod.categoryName) {
        const existing = await colCategories.findOne({ slug: slugify(prod.categoryName) });
        if (existing) categoryId = existing._id;
      }

      // ── Images ────────────────────────────────────────────
      const rawImages = imagesByProduct[prod.name] || [];
      const images = [];

      // 1) Conserver les images valides issues de la source
      for (let i = 0; i < rawImages.length; i++) {
        const raw = rawImages[i] || {};
        const alt = raw.alt || prod.name;
        const url = raw.url || '';
        if (isValidImageUrl(url)) {
          images.push({ url, alt, isPrimary: i === 0 });
        }
      }

      // 2) Si aucune image principale valide, en rechercher une
      if (images.length === 0) {
        console.log(`🔍 Recherche image principale pour "${prod.name}"…`);
        const mainUrl = await searchProductImage(prod.name);
        images.push({ url: mainUrl, alt: prod.name, isPrimary: true });
        imgFetched++;
      } else {
        // S'assurer que la première soit marquée isPrimary
        images[0].isPrimary = true;
      }

      // 3) Compléter pour atteindre au moins 3 images
      if (images.length < 3) {
        const needed = 3 - images.length;
        const extras = await fetchProductImages(prod.name, needed);

        // Déduplication et ajout en secondaires
        const existing = new Set(images.map((im) => im.url));
        for (const u of extras) {
          if (!isValidImageUrl(u) || existing.has(u)) continue;
          images.push({ url: u, alt: prod.name, isPrimary: false });
        }

        // Si malgré tout on n'a pas 3 images, compléter par placeholders
        while (images.length < 3) {
          const label = `${String(prod.name).substring(0, 20)}+${images.length + 1}`;
          images.push({
            url: `https://via.placeholder.com/600x600/4A5240/FFFFFF?text=${encodeURIComponent(label)}`,
            alt: prod.name,
            isPrimary: false,
          });
        }
      }

      // ── Variantes ─────────────────────────────────────────
      const rawVariants = variantsByProduct[prod.name] || [];
      const variants = rawVariants.map((v) => {
        const sku = generateSKU(prod.name, v.size, v.color);
        console.log(`🔖 ${sku} (${v.size || '—'} | ${v.color || '—'})`);
        return {
          sku,
          attributes: { color: v.color || '', size: v.size || '' },
          price: v.price || prod.price,
          stock: v.stock || 0,
          weight: v.weight || prod.weight || 0,
        };
      });

      // Produit sans variante → variante standard
      if (variants.length === 0) {
        const sku = generateSKU(prod.name, 'STD', 'Standard');
        variants.push({
          sku,
          attributes: { color: '', size: '' },
          price: prod.price,
          stock: prod.stock,
          weight: prod.weight || 0,
        });
        console.log(`🔖 ${sku} (variante unique)`);
      }

      // ── Tags ──────────────────────────────────────────────
      const tags = prod.tags && prod.tags.length > 0 ? prod.tags : slug.split('-').filter((w) => w.length > 2);

      // ── Document ──────────────────────────────────────────
      const doc = {
        name: prod.name,
        slug,
        description: prod.description,
        categoryId: categoryId || null,
        images,
        variants,
        price: prod.price,
        stock: prod.stock,
        tags,
        isFeatured: !!prod.isFeatured,
        isActive: !!prod.isActive,
        seo: {
          title: `${prod.name} | Dread-Locks by CM²`,
          description: prod.seoDescription || String(prod.description || '').substring(0, 160),
        },
        updatedAt: now,
      };

      const existing = await colProducts.findOne({ slug });
      const result = await colProducts.findOneAndUpdate(
        { slug },
        {
          $set: doc,
          $setOnInsert: {
            _id: new ObjectId(),
            averageRating: 0,
            reviewsCount: 0,
            salesCount: 0,
            createdAt: now,
          },
        },
        { upsert: true, returnDocument: 'after' }
      );

      if (!existing) {
        created++;
      } else {
        updated++;
      }
      const imagesCount = Array.isArray(images) ? images.length : 0;
      const variantsCount = Array.isArray(variants) ? variants.length : 0;
      console.log(`✅ ${existing ? 'Mis à jour' : 'Créé'} | ${variantsCount} variante(s) | ${imagesCount} image(s) | cat: ${prod.categoryName || '?'}`);
    }

    // ──────────────────────────────────────────────────────
    // RAPPORT FINAL
    // ──────────────────────────────────────────────────────
    console.log('\n' + '═'.repeat(60));
    console.log(' ✅ IMPORT TERMINÉ');
    console.log('═'.repeat(60));
    console.log(`📂 Catégories : ${categories.length} traitées`);
    console.log(`🛍️ Produits : ${created} créés | ${updated} mis à jour`);
    console.log(`📸 Images web : ${imgFetched} récupérées via API`);
    console.log('🔖 SKU : générés selon convention (NomT+taille-couleur)');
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
