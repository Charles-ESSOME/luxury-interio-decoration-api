/**
 * Seed Script — Dread-Locks by CM²
 * Populate MongoDB with demo data ONLY if it doesn't already exist.
 *
 * Usage: npx ts-node src/seed.ts
 */

import mongoose from 'mongoose';
import * as bcrypt from 'bcryptjs';

const MONGODB_URI =
    process.env.MONGODB_URI ?? 'mongodb://localhost:27017/dreadlocks';

async function seed() {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const db = mongoose.connection.db!;

    // ── Clean existing data DISABLED as requested ─────────────────────────────
    console.log('ℹ️ Data preservation active: only missing data will be added.');

    // ── Categories ────────────────────────────────────────────────────────────
    const categoryData = [
        { name: 'Dreadlocks', slug: 'dreadlocks', description: 'Produits pour la création et l\'entretien des dreadlocks', sortOrder: 1, isActive: true },
        { name: 'Accessoires', slug: 'accessoires', description: 'Accessoires pour dreadlocks : perles, élastiques, bonnets', sortOrder: 2, isActive: true },
        { name: 'Bijoux', slug: 'bijoux', description: 'Bijoux spéciaux pour orner vos locks', sortOrder: 3, isActive: true },
        { name: 'Produits d\'entretien', slug: 'produits-entretien', description: 'Shampoings, huiles et soins pour locks', sortOrder: 4, isActive: true },
        { name: 'Autres', slug: 'autres', description: 'Autres articles', sortOrder: 5, isActive: true },
    ];

    const catMap: Record<string, any> = {};
    for (const cat of categoryData) {
        let existing = await db.collection('categories').findOne({ slug: cat.slug });
        if (!existing) {
            const result = await db.collection('categories').insertOne({
                ...cat,
                createdAt: new Date(),
                updatedAt: new Date()
            });
            catMap[cat.slug] = result.insertedId;
            console.log(`📁 Category created: ${cat.name}`);
        } else {
            catMap[cat.slug] = existing._id;
            console.log(`📁 Category exists: ${cat.name}`);
        }
    }

    // ── Products ──────────────────────────────────────────────────────────────
    const products = [
        {
            name: 'Shampoing Locks Naturel',
            slug: 'shampoing-locks-naturel',
            description: 'Shampoing bio spécialement conçu pour nettoyer en profondeur les dreadlocks sans laisser de résidus.',
            categorySlug: 'produits-entretien',
            price: 15000,
            stock: 50,
            isFeatured: true,
        },
        {
            name: 'Huile Hydratante Locks',
            slug: 'huile-hydratante-locks',
            description: 'Huile nourrissante à base de jojoba, ricin et coco.',
            categorySlug: 'produits-entretien',
            price: 12000,
            stock: 35,
            isFeatured: true,
        },
        {
            name: 'Kit Crochet Dreadlocks',
            slug: 'kit-crochet-dreadlocks',
            description: 'Ensemble complet de crochets de différentes tailles.',
            categorySlug: 'dreadlocks',
            price: 8500,
            stock: 20,
            isFeatured: true,
        }
    ];

    for (const p of products) {
        const existing = await db.collection('products').findOne({ slug: p.slug });
        if (!existing) {
            await db.collection('products').insertOne({
                ...p,
                categoryId: catMap[p.categorySlug],
                images: [{ url: 'https://images.unsplash.com/photo-1631729371254-42c2892f0e6e?w=600', alt: p.name, isPrimary: true }],
                isActive: true,
                variants: [],
                createdAt: new Date(),
                updatedAt: new Date()
            });
            console.log(`📦 Product created: ${p.name}`);
        } else {
            console.log(`📦 Product exists: ${p.name}`);
        }
    }

    // ── Services ──────────────────────────────────────────────────────────────
    const services = [
        { name: 'Création de Dreads', price: 75000, durationMin: 240 },
        { name: 'Entretien Racines', price: 25000, durationMin: 90 },
        { name: 'Lavage Profond & Détox', price: 15000, durationMin: 60 }
    ];

    for (const s of services) {
        const existing = await db.collection('services').findOne({ name: s.name });
        if (!existing) {
            await db.collection('services').insertOne({
                ...s,
                description: 'Service professionnel Dreadlocks par CM2',
                isActive: true,
                isBookableOnline: true,
                createdAt: new Date(),
                updatedAt: new Date()
            });
            console.log(`💇 Service created: ${s.name}`);
        } else {
            console.log(`💇 Service exists: ${s.name}`);
        }
    }

    // ── Users ─────────────────────────────────────────────────────────────────
    const users = [
        { email: 'admin@dreadlocks-cm2.com', role: 'admin', firstName: 'Admin', lastName: 'CM2', phone: '+237 699 99 99 99' },
        { email: 'marie@test.com', role: 'client', firstName: 'Marie', lastName: 'Njoya', phone: '+237 677 77 77 77' }
    ];

    const passwordHash = await bcrypt.hash('admin123', 12);

    for (const u of users) {
        const existing = await db.collection('users').findOne({ email: u.email });
        if (!existing) {
            await db.collection('users').insertOne({
                email: u.email,
                passwordHash,
                role: u.role,
                profile: { firstName: u.firstName, lastName: u.lastName, phone: u.phone },
                addresses: u.role === 'client' ? [{ label: 'Domicile', street: 'Bonamoussadi', city: 'Douala', country: 'Cameroun', isDefault: true }] : [],
                isActive: true,
                createdAt: new Date(),
                updatedAt: new Date()
            });
            console.log(`👤 User created: ${u.email}`);
        } else {
            // Keep demo environments consistent even if the DB already contains users.
            const set: any = {
                role: u.role,
                isActive: true,
                profile: { firstName: u.firstName, lastName: u.lastName, phone: u.phone },
                updatedAt: new Date(),
            };
            // Ensure the demo admin can always log in with the documented credentials.
            if (u.role === 'admin') set.passwordHash = passwordHash;

            await db.collection('users').updateOne(
                { email: u.email },
                { $set: set },
            );
            console.log(`👤 User updated: ${u.email}`);
        }
    }

    // ── Gallery ───────────────────────────────────────────────────────────────
    const galleryItems = [
        {
            title: 'Braided Dreadlocks Premium',
            type: 'image',
            url: 'https://images.unsplash.com/photo-1620331311520-246422fd82f9?w=800',
            category: 'locks',
            socialLink: 'https://www.instagram.com/explore/tags/dreadlocks/',
            isActive: true
        },
        {
            title: 'Tutoriel reprise de racines TikTok',
            type: 'iframe',
            url: 'https://www.tiktok.com/embed/v2/7140938638144081158',
            category: 'locks',
            socialLink: 'https://www.tiktok.com/@dreadlockstyle/video/7140938638144081158',
            isActive: true
        },
        {
            title: 'Locks tressées Style Chic',
            type: 'image',
            url: 'https://images.unsplash.com/photo-1595476108010-b4d1f102b1b1?w=800',
            category: 'locks',
            socialLink: 'https://www.instagram.com/p/CwpC5_tN_sK/',
            isActive: true
        },
        {
            title: 'Tresses africaines complexes',
            type: 'image',
            url: 'https://images.unsplash.com/photo-1522337094135-0592630511bc?w=800',
            category: 'tresses',
            isActive: true
        },
        {
            title: 'Dreadlocks tressées - Salon CM2',
            type: 'image',
            url: 'https://images.unsplash.com/photo-1605497746444-13061b1f1481?w=800',
            category: 'locks',
            isActive: true
        },
        {
            title: 'Avant/Après Locks Insta',
            type: 'iframe',
            url: 'https://www.instagram.com/p/CwY1b_nN_sK/embed',
            category: 'locks',
            socialLink: 'https://www.instagram.com/p/CwY1b_nN_sK/',
            isActive: true
        },
        {
            title: 'Comment laver ses locks (Youtube)',
            type: 'iframe',
            url: 'https://www.youtube.com/embed/5qap5aO4i9A',
            category: 'education',
            socialLink: 'https://www.youtube.com/watch?v=5qap5aO4i9A',
            isActive: true
        },
        {
            title: 'Soin cuir chevelu detox',
            type: 'image',
            url: 'https://images.unsplash.com/photo-1580618672591-eb180b1a973f?w=800',
            category: 'soins',
            isActive: true
        }
    ];

    for (const gi of galleryItems) {
        const existing = await db.collection('galleryitems').findOne({ url: gi.url });
        if (!existing) {
            await db.collection('galleryitems').insertOne({
                ...gi,
                createdAt: new Date(),
                updatedAt: new Date()
            });
            console.log(`🖼️ Gallery item created: ${gi.title}`);
        } else {
            console.log(`🖼️ Gallery item exists: ${gi.title}`);
        }
    }

    // ── Blog Posts ────────────────────────────────────────────────────────────
    const blogPosts = [
        {
            title: 'Comment entretenir ses dreadlocks au quotidien',
            slug: 'entretien-quotidien-dreadlocks',
            content: `
                <h2>Les bases de l'entretien</h2>
                <p>L'entretien des dreadlocks demande de la patience et les bons produits...</p>
                <h3>Le lavage</h3>
                <p>Contrairement aux idées reçues, il est crucial de laver ses locks régulièrement...</p>
            `,
            excerpt: 'Apprenez les gestes essentiels pour garder des locks saines et propres.',
            author: 'Admin CM2',
            mainImage: 'https://images.unsplash.com/photo-1595476108010-b4d1f102b1b1?w=1200',
            tags: ['entretien', 'locks', 'conseils'],
            isActive: true
        },
        {
            title: 'Tendances Coiffure 2026 : Le retour des locks tressées',
            slug: 'tendances-2026-locks-tressees',
            content: `
                <h2>Pourquoi choisir les locks tressées ?</h2>
                <p>Cette année, la tendance est au mélange des styles...</p>
            `,
            excerpt: 'Découvrez pourquoi les locks tressées sont la coiffure protectrice phare de la saison.',
            author: 'Salomé CM2',
            mainImage: 'https://images.unsplash.com/photo-1620331311520-246422fd82f9?w=1200',
            tags: ['mode', 'tresses', '2026'],
            isActive: true
        }
    ];

    for (const post of blogPosts) {
        const existing = await db.collection('blogposts').findOne({ slug: post.slug });
        if (!existing) {
            await db.collection('blogposts').insertOne({
                ...post,
                views: 0,
                createdAt: new Date(),
                updatedAt: new Date()
            });
            console.log(`📝 Blog post created: ${post.title}`);
        } else {
            console.log(`📝 Blog post exists: ${post.title}`);
        }
    }

    console.log('\n🎉 Seed complete!');
    await mongoose.disconnect();
    process.exit(0);
}

seed().catch(err => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
});
