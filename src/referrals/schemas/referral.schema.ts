import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ReferralDocument = Referral & Document;

export enum ReferralStatus {
    PENDING = 'pending',     // commande payée, pas encore livrée
    VALIDATED = 'validated', // commande livrée, avoir acquis par le parrain
    CANCELLED = 'cancelled', // commande annulée / remboursée ou annulation admin
}

@Schema({ _id: false })
export class ReferralHistoryEntry {
    @Prop({ type: String, enum: ReferralStatus, required: true })
    status: ReferralStatus;

    @Prop({ default: () => new Date() })
    at: Date;

    /** 'system' ou l'identifiant de l'administrateur */
    @Prop({ default: 'system' })
    actor: string;

    @Prop()
    reason?: string;
}

@Schema({ timestamps: true })
export class Referral {
    @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
    referrerId: Types.ObjectId;

    @Prop({ type: Types.ObjectId, ref: 'User' })
    refereeId?: Types.ObjectId;

    @Prop() refereeName?: string;
    @Prop() refereeEmail?: string;

    @Prop({ required: true })
    code: string;

    @Prop({ type: Types.ObjectId, ref: 'Order', required: true, unique: true })
    orderId: Types.ObjectId;

    /** Montant servant de base au calcul (hors livraison). */
    @Prop({ required: true, min: 0 })
    orderAmount: number;

    @Prop({ required: true, min: 0 })
    bonusPercent: number;

    @Prop({ required: true, min: 0 })
    bonusAmount: number;

    @Prop({ type: String, enum: ReferralStatus, default: ReferralStatus.PENDING, index: true })
    status: ReferralStatus;

    @Prop({ type: [ReferralHistoryEntry], default: [] })
    history: ReferralHistoryEntry[];
}

export const ReferralSchema = SchemaFactory.createForClass(Referral);
ReferralSchema.index({ createdAt: -1 });
