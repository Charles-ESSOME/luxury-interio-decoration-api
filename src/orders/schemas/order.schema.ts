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
    SASPAY = 'saspay',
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

/** Page de paiement SasPay ouverte pour la commande, et dernier état relu auprès de SasPay. */
@Schema({ _id: false })
export class SaspayPayment {
    @Prop({ required: true }) sessionId: string;
    @Prop({ required: true }) checkoutUrl: string;
    /** PENDING, PAID, EXPIRED ou CANCELLED. */
    @Prop({ required: true }) status: string;
    @Prop({ required: true }) createdAt: Date;
    @Prop() checkedAt?: Date;
    @Prop() transactionId?: string;
    @Prop() transactionStatus?: string;
    /** Opérateur utilisé, par exemple « mtn_cm » (connu par webhook). */
    @Prop() network?: string;
}
const SaspayPaymentSchema = SchemaFactory.createForClass(SaspayPayment);

/** Demande de paiement envoyée sur le téléphone du client, sans quitter le site. */
@Schema({ _id: false })
export class SaspayAttempt {
    /** Clé d'idempotence envoyée à SasPay. */
    @Prop({ required: true }) key: string;
    @Prop({ required: true }) network: string;
    @Prop({ required: true }) phone: string;
    /** SENDING (réponse de SasPay inconnue), PENDING, SUCCESS, FAILED ou CANCELLED. */
    @Prop({ required: true }) status: string;
    @Prop({ required: true }) createdAt: Date;
    @Prop() checkedAt?: Date;
    @Prop() paymentId?: string;
    /** Page de l'opérateur, quand il en impose une. */
    @Prop() checkoutUrl?: string;
    /** Montant débité, frais compris. */
    @Prop() debitedAmount?: number;
}
const SaspayAttemptSchema = SchemaFactory.createForClass(SaspayAttempt);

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

    @Prop({ type: SaspayPaymentSchema })
    saspay?: SaspayPayment;

    @Prop({ type: [SaspayAttemptSchema], default: [] })
    saspayAttempts: SaspayAttempt[];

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
OrderSchema.index({ 'saspay.status': 1, 'saspay.checkedAt': 1 });
OrderSchema.index({ 'saspay.transactionId': 1 }, { sparse: true });
OrderSchema.index({ 'saspayAttempts.status': 1, 'saspayAttempts.createdAt': 1 });
OrderSchema.index({ 'saspayAttempts.phone': 1, 'saspayAttempts.createdAt': 1 });
OrderSchema.index({ 'saspayAttempts.paymentId': 1 });
