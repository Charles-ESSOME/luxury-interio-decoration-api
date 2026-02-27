import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type BookingDocument = Booking & Document;

export enum BookingStatus {
    PENDING = 'pending',
    CONFIRMED = 'confirmed',
    CANCELLED = 'cancelled',
    COMPLETED = 'completed',
    NO_SHOW = 'no_show',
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

    // Infos client pour réservation sans compte
    @Prop({ required: true }) clientName: string;
    @Prop({ required: true }) clientPhone: string;
    @Prop() clientEmail?: string;

    @Prop()
    notes?: string;

    @Prop({ default: false })
    reminderSent: boolean;
}

export const BookingSchema = SchemaFactory.createForClass(Booking);
BookingSchema.index({ slotDate: 1, slotTime: 1 });
BookingSchema.index({ userId: 1 });
BookingSchema.index({ status: 1 });
