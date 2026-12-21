import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ReferralSettingsDocument = ReferralSettings & Document;

/** Document unique (key = 'default') qui porte les réglages du programme. */
@Schema({ timestamps: true })
export class ReferralSettings {
    @Prop({ default: 'default', unique: true })
    key: string;

    @Prop({ default: true })
    enabled: boolean;

    /** Pourcentage du montant de la commande (hors livraison) crédité au parrain. */
    @Prop({ default: 5, min: 0, max: 100 })
    bonusPercent: number;

    /** Si vrai, seule la première commande du filleul rapporte un bonus. */
    @Prop({ default: true })
    firstOrderOnly: boolean;

    /** Durée de mémorisation du lien dans le navigateur du filleul (jours). */
    @Prop({ default: 30, min: 1 })
    trackingDays: number;
}

export const ReferralSettingsSchema = SchemaFactory.createForClass(ReferralSettings);
