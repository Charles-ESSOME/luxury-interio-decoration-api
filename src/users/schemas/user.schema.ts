import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { ApiProperty } from '@nestjs/swagger';

export type UserDocument = User & Document;

export enum UserRole {
    CLIENT = 'client',
    /** Accès complet, y compris la gestion de l'équipe. */
    ADMIN = 'admin',
    /** Tout sauf la gestion de l'équipe. */
    MANAGER = 'manager',
    /** Commandes, réservations et consultation des clients. */
    SALES = 'sales',
    /** Catalogue, blog, galerie et avis. */
    EDITOR = 'editor',
}

@Schema({ timestamps: true })
export class User {
    @ApiProperty()
    @Prop({ required: true, unique: true, lowercase: true, trim: true })
    email: string;

    @Prop({ select: false })
    passwordHash?: string;

    /** Dernier changement de mot de passe : les sessions ouvertes avant sont refusées. */
    @Prop({ select: false })
    passwordChangedAt?: Date;

    /** Déconnexion forcée par un administrateur : les sessions ouvertes avant sont refusées. */
    @Prop({ select: false })
    sessionsRevokedAt?: Date;

    @Prop()
    lastLoginAt?: Date;

    /** Compte créé depuis l'admin dont le titulaire n'a pas encore choisi son mot de passe. */
    @Prop()
    invitedAt?: Date;

    @Prop({ type: String, enum: UserRole, default: UserRole.CLIENT })
    role: UserRole;

    @Prop({ type: Object })
    profile: {
        firstName: string;
        lastName: string;
        phone: string;
        avatar?: string;
    };

    @Prop([
        {
            label: String,
            street: String,
            city: String,
            country: String,
            zip: String,
            isDefault: { type: Boolean, default: false },
        },
    ])
    addresses: Array<{
        label: string;
        street: string;
        city: string;
        country: string;
        zip: string;
        isDefault: boolean;
    }>;

    @Prop()
    googleId?: string;

    @Prop([String])
    wishlist: string[];

    @Prop({ default: true })
    isActive: boolean;

    // Réservés à l'équipe : exclus par défaut pour ne pas partir dans le profil du client.
    @Prop({ select: false })
    suspendedReason?: string;

    @Prop({ select: false })
    adminNotes?: string;

    /** Code de parrainage personnel, ex. MARIE-7K2P (généré à la demande). */
    @Prop({ unique: true, sparse: true, uppercase: true })
    referralCode?: string;

    /** Parrain de ce client (le premier enregistré est conservé). */
    @Prop({ type: Types.ObjectId, ref: 'User' })
    referredBy?: Types.ObjectId;

    /** Date du rattachement au parrain. */
    @Prop()
    referredAt?: Date;

    /** Permet à l'admin de désactiver le code d'un parrain. */
    @Prop({ default: true })
    referralActive: boolean;

    /** Solde d'avoir (FCFA) gagné via le parrainage. */
    @Prop({ default: 0, min: 0 })
    creditBalance: number;

    @Prop()
    resetPasswordToken?: string;

    @Prop()
    resetPasswordExpires?: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);
UserSchema.index({ role: 1, createdAt: -1 });
UserSchema.index({ referredBy: 1 }, { sparse: true });
