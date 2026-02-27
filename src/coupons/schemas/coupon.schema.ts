import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type CouponDocument = Coupon & Document;

export enum CouponType {
    PERCENT = 'percent',
    FIXED = 'fixed',
}

@Schema({ timestamps: true })
export class Coupon {
    @Prop({ required: true, unique: true, uppercase: true, trim: true })
    code: string;

    @Prop({ type: String, enum: CouponType, required: true })
    type: CouponType;

    @Prop({ required: true, min: 0 })
    value: number;

    @Prop({ default: 0 })
    minOrder: number;

    @Prop({ default: 0 }) // 0 = illimité
    maxUses: number;

    @Prop({ default: 0 })
    usedCount: number;

    @Prop()
    expiresAt?: Date;

    @Prop({ default: true })
    isActive: boolean;
}

export const CouponSchema = SchemaFactory.createForClass(Coupon);
