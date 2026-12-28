/**
 * Seed Script — comptes de départ LUNÉA (admin et client de test).
 * Le catalogue cadeaux se charge à part : npm run seed:gifts -- --apply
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

    console.log('\n🎉 Seed complete!');
    await mongoose.disconnect();
    process.exit(0);
}

seed().catch(err => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
});
