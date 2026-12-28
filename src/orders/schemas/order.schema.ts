import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type OrderDocument = Order & Document;

export enum OrderStatus {
    PENDING = 'pending',
    CONFIRMED = 'confirmed',
    SHIPPED = 'shipped',
    DELIVERED = 'delivered',
    CANCELLED = 'cancelled',
    REFUNDED = 'refunded',
}

export enum PaymentMethod {
    OM_MOMO = 'om_momo',
    CARD = 'card',
    PAYPAL = 'paypal',
    STRIPE = 'stripe',
    CINETPAY = 'cinetpay',
    PAYDUNYA = 'paydunya',
    ON_DELIVERY = 'on_delivery',
}

class OrderItem {
    @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
    productId: Types.ObjectId;

    @Prop()
    variantId?: string;

    @Prop({ required: true })
    productName: string;

    @Prop()
    variantLabel?: string;

    /** Texte à faire figurer sur l'article (prénoms, date, message). */
    @Prop()
    personalization?: string;

    @Prop({ required: true, min: 1 })
    qty: number;

    @Prop({ required: true, min: 0 })
    unitPrice: number;
}

class ShippingAddress {
    @Prop({ required: true }) firstName: string;
    @Prop({ required: true }) lastName: string;
    @Prop({ required: true }) street: string;
    @Prop({ required: true }) city: string;
    @Prop({ required: true }) country: string;
    @Prop() zip?: string;
    @Prop({ required: true }) phone: string;
    @Prop({ required: true }) email: string;
}

@Schema({ timestamps: true })
export class Order {
    @Prop({ type: Types.ObjectId, ref: 'User' })
    userId?: Types.ObjectId;

    @Prop({ type: [OrderItem], required: true })
    items: OrderItem[];

    @Prop({ type: ShippingAddress, required: true })
    shippingAddress: ShippingAddress;

    @Prop({ required: true, min: 0 })
    subtotal: number;

    @Prop({ default: 0 })
    shippingFee: number;

    @Prop({ default: 0 })
    discount: number;

    @Prop({ required: true, min: 0 })
    totalAmount: number;

    @Prop({ type: String, enum: OrderStatus, default: OrderStatus.PENDING })
    status: OrderStatus;

    @Prop({ type: String, enum: PaymentMethod })
    paymentMethod: PaymentMethod;

    @Prop()
    paymentRef?: string;

    @Prop({ default: false })
    isPaid: boolean;

    @Prop()
    trackingNumber?: string;

    @Prop()
    couponCode?: string;

    /** Code de parrainage utilisé pour cette commande (si valide). */
    @Prop()
    referralCode?: string;

    @Prop({ type: Types.ObjectId, ref: 'User' })
    referrerId?: Types.ObjectId;

    /** Avoir déduit du montant à payer. */
    @Prop({ default: 0, min: 0 })
    creditUsed: number;

    @Prop()
    notes?: string;
}

export const OrderSchema = SchemaFactory.createForClass(Order);
OrderSchema.index({ userId: 1 });
OrderSchema.index({ status: 1 });
OrderSchema.index({ referrerId: 1 });
OrderSchema.index({ createdAt: -1 });
