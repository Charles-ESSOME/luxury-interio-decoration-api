/**
 * Seed Script — Luxury Interior Decoration
 * Populate MongoDB with demo data ONLY if it doesn't already exist.
 *
 * Usage: SEED_PASSWORD=... npx ts-node src/seed.ts
 * Sans SEED_PASSWORD, un mot de passe aléatoire est généré et affiché à la création.
 * Le mot de passe d'un compte existant n'est jamais modifié.
 */

import mongoose from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';

const MONGODB_URI =
    process.env.MONGODB_URI ?? 'mongodb://localhost:27017/luxury-interior';

async function seed() {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const db = mongoose.connection.db!;

    // ── Categories ────────────────────────────────────────────────────────────
    const categoryData = [
        { name: 'Salon', slug: 'salon', description: 'Canapés, tables basses et fauteuils pour votre séjour', sortOrder: 1, isActive: true },
        { name: 'Luminaires', slug: 'luminaires', description: 'Lampes, suspensions et lustres designs', sortOrder: 2, isActive: true },
        { name: 'Chambre', slug: 'chambre', description: 'Lits, tables de chevet et rangements élégants', sortOrder: 3, isActive: true },
        { name: 'Accessoires', slug: 'accessoires', description: 'Vases, miroirs et objets de décoration', sortOrder: 4, isActive: true },
        { name: 'Bureau', slug: 'bureau', description: 'Mobilier de bureau ergonomique et luxueux', sortOrder: 5, isActive: true },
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
            name: 'Canapé Velvet Royal',
            slug: 'canape-velvet-royal',
            description: 'Un canapé en velours bleu profond avec des pieds en laiton, alliant confort extrême et design sophistiqué.',
            categorySlug: 'salon',
            price: 1200000,
            stock: 10,
            isFeatured: true,
            imageUrl: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=800&q=80',
        },
        {
            name: 'Suspension Cristale Moderne',
            slug: 'suspension-cristale-moderne',
            description: 'Lustre minimaliste en cristal et structure noire mate, parfait pour une salle à manger.',
            categorySlug: 'luminaires',
            price: 450000,
            stock: 15,
            isFeatured: true,
            imageUrl: 'https://images.unsplash.com/photo-1770816307196-a3eb4fed5e3e?auto=format&fit=crop&w=800&q=80',
        },
        {
            name: 'Table Basse Marbre Blanc',
            slug: 'table-basse-marbre-blanc',
            description: 'Table basse en marbre de Carrare véritable et base en acier inoxydable doré.',
            categorySlug: 'salon',
            price: 850000,
            stock: 5,
            isFeatured: true,
            imageUrl: 'https://images.unsplash.com/photo-1784653548767-096fca903647?auto=format&fit=crop&w=800&q=80',
        }
    ];

    for (const { imageUrl, ...p } of products) {
        const existing = await db.collection('products').findOne({ slug: p.slug });
        if (!existing) {
            await db.collection('products').insertOne({
                ...p,
                categoryId: catMap[p.categorySlug],
                images: [{ url: imageUrl, alt: p.name, isPrimary: true }],
                isActive: true,
                variants: [],
                createdAt: new Date(),
                updatedAt: new Date()
            });
            console.log(`📦 Product created: ${p.name}`);
        } else {
            await db.collection('products').updateOne(
                { _id: existing._id },
                { $set: { images: [{ url: imageUrl, alt: p.name, isPrimary: true }], updatedAt: new Date() } },
            );
            console.log(`📦 Product updated: ${p.name}`);
        }
    }

    // ── Services ──────────────────────────────────────────────────────────────
    const services = [
        { name: 'Conseil Déco Personnalisé', price: 150000, durationMin: 90 },
        { name: 'Planification d\'Espace 3D', price: 300000, durationMin: 180 },
        { name: 'Home Staging Complet', price: 1000000, durationMin: 480 }
    ];

    for (const s of services) {
        const existing = await db.collection('services').findOne({ name: s.name });
        if (!existing) {
            await db.collection('services').insertOne({
                ...s,
                description: 'Expertise en design d\'intérieur par Luxury Interior',
                isActive: true,
                isBookableOnline: true,
                createdAt: new Date(),
                updatedAt: new Date()
            });
            console.log(`🛋️ Service created: ${s.name}`);
        } else {
            console.log(`🛋️ Service exists: ${s.name}`);
        }
    }

    // ── Users ─────────────────────────────────────────────────────────────────
    const users = [
        { email: 'admin@luxury-interior.com', role: 'admin', firstName: 'Admin', lastName: 'Luxury', phone: '+237 600 00 00 00' },
        { email: 'client@test.com', role: 'client', firstName: 'Jean', lastName: 'Dupont', phone: '+237 611 11 11 11' }
    ];

    const seedPassword = process.env.SEED_PASSWORD || randomBytes(12).toString('base64url');
    const passwordHash = await bcrypt.hash(seedPassword, 12);

    for (const u of users) {
        const existing = await db.collection('users').findOne({ email: u.email });
        if (!existing) {
            await db.collection('users').insertOne({
                email: u.email,
                passwordHash,
                role: u.role,
                profile: { firstName: u.firstName, lastName: u.lastName, phone: u.phone },
                addresses: u.role === 'client' ? [{ label: 'Domicile', street: 'Bastos', city: 'Yaoundé', country: 'Cameroun', isDefault: true }] : [],
                isActive: true,
                createdAt: new Date(),
                updatedAt: new Date()
            });
            console.log(`👤 User created: ${u.email}`);
            if (!process.env.SEED_PASSWORD) console.log(`🔑 Mot de passe généré : ${seedPassword}`);
        } else {
            const set: any = {
                role: u.role,
                isActive: true,
                profile: { firstName: u.firstName, lastName: u.lastName, phone: u.phone },
                updatedAt: new Date(),
            };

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
            title: 'Salon Minimaliste Moderne',
            type: 'image',
            url: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=800',
            category: 'living-room',
            isActive: true
        },
        {
            title: 'Chambre à Coucher Luxueuse',
            type: 'image',
            url: 'https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?w=800',
            category: 'bedroom',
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
            title: 'Les tendances du design d\'intérieur en 2026',
            slug: 'tendances-design-2026',
            content: `
                <h2>Le retour au naturel</h2>
                <p>En 2026, la tendance est aux matériaux durables et organiques...</p>
                <h3>Le minimalisme chaleureux</h3>
                <p>Évitez les espaces froids et privilégiez les textures riches...</p>
            `,
            excerpt: 'Découvrez les styles, couleurs et matériaux qui définiront nos intérieurs cette année.',
            author: 'Expert Luxury',
            mainImage: 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1200&q=80',
            tags: ['design', 'tendances', '2026'],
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
            await db.collection('blogposts').updateOne(
                { _id: existing._id },
                { $set: { mainImage: post.mainImage, updatedAt: new Date() } },
            );
            console.log(`📝 Blog post updated: ${post.title}`);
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
