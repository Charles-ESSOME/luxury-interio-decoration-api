import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

import { OCCASIONS } from '../../common/occasions';

export type ProductDocument = Product & Document;

class ProductImage {
    @Prop({ required: true })
    url: string;

    @Prop()
    alt?: string;

    @Prop({ default: false })
    isPrimary: boolean;
}

class ProductVariant {
    @Prop({ required: true })
    sku: string;

    @Prop({ type: Object })
    attributes: {
        color?: string;
        size?: string;
        [key: string]: string | undefined;
    };

    @Prop({ required: true, min: 0 })
    price: number;

    @Prop({ required: true, min: 0, default: 0 })
    stock: number;
}

@Schema({ timestamps: true })
export class Product {
    @Prop({ required: true, trim: true })
    name: string;

    @Prop({ required: true, unique: true, lowercase: true, trim: true })
    slug: string;

    @Prop({ required: true })
    description: string;

    @Prop({ type: Types.ObjectId, ref: 'Category', required: true })
    categoryId: Types.ObjectId;

    @Prop({ type: [ProductImage], default: [] })
    images: ProductImage[];

    @Prop({ type: [ProductVariant], default: [] })
    variants: ProductVariant[];

    // Prix par défaut (si pas de variantes)
    @Prop({ min: 0 })
    price?: number;

    @Prop({ min: 0, default: 0 })
    stock?: number;

    // SEO
    @Prop()
    seoTitle?: string;

    @Prop()
    seoDescription?: string;

    @Prop([String])
    tags: string[];

    /** Occasions pour lesquelles ce cadeau est proposé. */
    @Prop({ type: [String], enum: OCCASIONS, default: [] })
    occasions: string[];

    /** Le client indique un texte (prénoms, date, message) à faire figurer sur l'article. */
    @Prop({ default: false })
    isPersonalizable: boolean;

    @Prop({ default: false })
    isFeatured: boolean;

    @Prop({ default: true })
    isActive: boolean;

    // Stats calculées
    @Prop({ default: 0 })
    reviewsCount: number;

    @Prop({ default: 0, min: 0, max: 5 })
    averageRating: number;

    @Prop({ default: 0 })
    salesCount: number;
}

export const ProductSchema = SchemaFactory.createForClass(Product);

// Index pour la recherche full-text
ProductSchema.index({ name: 'text', description: 'text', tags: 'text' });
ProductSchema.index({ categoryId: 1 });
ProductSchema.index({ isActive: 1 });
ProductSchema.index({ occasions: 1 });
