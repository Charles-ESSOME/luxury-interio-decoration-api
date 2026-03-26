import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type BookingDocument = Booking & Document;

export enum BookingStatus {
    PENDING = 'pending',
    CONFIRMED = 'confirmed',
    CANCELLED = 'cancelled',
    COMPLETED = 'completed',
    NO_SHOW = 'no_show',
    CANCEL_REQUESTED = 'cancel_requested',
}

export enum PaymentStatus {
    PENDING = 'pending',
    PAID = 'paid',
    FAILED = 'failed',
}

export enum PaymentType {
    DEPOSIT = 'deposit',   // 25%
    FULL = 'full',         // 100%
}

@Schema({ timestamps: true })
export class Booking {
    @Prop({ type: Types.ObjectId, ref: 'User' })
    userId?: Types.ObjectId;

    @Prop({ type: Types.ObjectId, ref: 'Service', required: true })
    serviceId: Types.ObjectId;

    @Prop({ required: true }) // ISO date string YYYY-MM-DD
    slotDate: string;

    @Prop({ required: true }) // HH:MM
    slotTime: string;

    @Prop({ required: true, min: 1 })
    durationMin: number;

    @Prop({ type: String, enum: BookingStatus, default: BookingStatus.PENDING })
    status: BookingStatus;

    @Prop()
    cancelReason?: string;

    // Infos client pour réservation sans compte
    @Prop({ required: true }) clientName: string;
    @Prop({ required: true }) clientPhone: string;
    @Prop() clientEmail?: string;

    @Prop()
    notes?: string;

    @Prop({ default: false })
    reminderSent: boolean;

    // ── Paiement ──────────────────────────────────────────────────────────────
    @Prop({ type: String, enum: PaymentType, default: null })
    paymentType?: PaymentType;          // 'deposit' (25%) ou 'full' (100%)

    @Prop({ default: 0 })
    servicePrice: number;               // Prix total du service au moment de la réservation

    @Prop({ default: 0 })
    amountPaid: number;                  // Montant effectivement payé

    @Prop()
    paymentTxRef?: string;              // Référence transaction Flutterwave (tx_ref)

    @Prop()
    paymentTransactionId?: string;      // ID transaction Flutterwave

    @Prop({ type: String, enum: PaymentStatus, default: PaymentStatus.PENDING })
    paymentStatus: PaymentStatus;       // Statut du paiement
}

export const BookingSchema = SchemaFactory.createForClass(Booking);
BookingSchema.index({ slotDate: 1, slotTime: 1 });
BookingSchema.index({ userId: 1 });
BookingSchema.index({ status: 1 });
BookingSchema.index({ paymentStatus: 1 });
BookingSchema.index({ cancelReason: 1 });
