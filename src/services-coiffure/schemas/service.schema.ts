import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ServiceDocument = Service & Document;

@Schema({ timestamps: true })
export class Service {
    @Prop({ required: true, trim: true })
    name: string;

    @Prop({ required: true })
    description: string;

    @Prop({ required: true, min: 0 })
    durationMin: number; // durée en minutes

    @Prop({ required: true, min: 0 })
    price: number;

    @Prop()
    image?: string;

    @Prop({ default: true })
    isActive: boolean;

    @Prop({ default: 0 })
    sortOrder: number;

    @Prop({ default: true })
    isBookableOnline: boolean;
}

export const ServiceSchema = SchemaFactory.createForClass(Service);
