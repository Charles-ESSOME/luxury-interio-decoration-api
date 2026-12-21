import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type CreditTransactionDocument = CreditTransaction & Document;

export enum CreditTransactionType {
    REFERRAL_BONUS = 'referral_bonus',       // + avoir gagné
    REFERRAL_REVERSAL = 'referral_reversal', // - bonus repris (commande remboursée)
    ORDER_PAYMENT = 'order_payment',         // - avoir utilisé au paiement
    ORDER_REFUND = 'order_refund',           // + avoir rendu (commande annulée)
    ADMIN_ADJUSTMENT = 'admin_adjustment',   // +/- ajustement manuel
}

@Schema({ timestamps: true })
export class CreditTransaction {
    @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
    userId: Types.ObjectId;

    @Prop({ type: String, enum: CreditTransactionType, required: true })
    type: CreditTransactionType;

    /** Montant signé : positif = crédit, négatif = débit. */
    @Prop({ required: true })
    amount: number;

    @Prop({ required: true })
    balanceAfter: number;

    @Prop({ type: Types.ObjectId, ref: 'Referral' })
    referralId?: Types.ObjectId;

    @Prop({ type: Types.ObjectId, ref: 'Order' })
    orderId?: Types.ObjectId;

    @Prop()
    note?: string;

    @Prop({ default: 'system' })
    actor: string;
}

export const CreditTransactionSchema = SchemaFactory.createForClass(CreditTransaction);
CreditTransactionSchema.index({ createdAt: -1 });
