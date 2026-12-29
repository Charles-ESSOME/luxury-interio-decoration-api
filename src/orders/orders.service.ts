import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import mongoose from 'mongoose';
import { Order, OrderDocument, OrderStatus, PaymentMethod, SaspayAttempt } from './schemas/order.schema';
import { ProductsService } from '../products/products.service';

import { IsString, IsNumber, IsOptional, ValidateNested, IsArray, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class OrderItemDto {
    @IsString()
    productId: string;

    @IsOptional()
    @IsString()
    variantId?: string;

    @IsString()
    productName: string;

    @IsOptional()
    @IsString()
    variantLabel?: string;

    @IsOptional()
    @IsString()
    @MaxLength(300)
    personalization?: string;

    @IsNumber()
    @Min(1)
    qty: number;

    @IsNumber()
    @Min(0)
    unitPrice: number;
}

export class ShippingAddressDto {
    @IsString()
    firstName: string;

    @IsString()
    lastName: string;

    @IsString()
    street: string;

    @IsString()
    city: string;

    @IsString()
    country: string;

    @IsOptional()
    @IsString()
    zip?: string;

    @IsString()
    phone: string;

    @IsString()
    email: string;
}

export class CreateOrderDto {
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => OrderItemDto)
    items: OrderItemDto[];

    @IsOptional()
    @Type(() => ShippingAddressDto)
    shippingAddress: ShippingAddressDto;

    @IsNumber()
    @Min(0)
    subtotal: number;

    @IsNumber()
    @Min(0)
    shippingFee: number;

    @IsNumber()
    @Min(0)
    discount: number;

    @IsNumber()
    @Min(0)
    totalAmount: number;

    @IsString()
    paymentMethod: string;

    @IsOptional()
    @IsString()
    couponCode?: string;

    @IsOptional()
    @IsString()
    notes?: string;

    @IsOptional()
    @IsString()
    userId?: string;

    /** Code de parrainage saisi ou mémorisé (ignoré s'il est invalide). */
    @IsOptional()
    @IsString()
    referralCode?: string;

    /** Avoir que le client souhaite déduire (plafonné côté serveur). */
    @IsOptional()
    @IsNumber()
    @Min(0)
    creditToUse?: number;
}

import { MailsService } from '../mails/mails.service';
import { ReferralsService } from '../referrals/referrals.service';

/** Demandes de paiement dont l'issue n'est pas encore connue. */
const OPEN_ATTEMPT = ['SENDING', 'PENDING'];

@Injectable()
export class OrdersService {
    constructor(
        @InjectModel(Order.name) private orderModel: Model<OrderDocument>,
        private productsService: ProductsService,
        private mailsService: MailsService,
        private referralsService: ReferralsService,
    ) { }

    async create(dto: CreateOrderDto): Promise<OrderDocument> {
        if (!dto.items || dto.items.length === 0) {
            throw new BadRequestException('La commande doit contenir au moins un article');
        }

        // Recompute prices server-side to prevent tampering.
        const productIds = Array.from(new Set(dto.items.map((i) => i.productId)));
        const products = await this.productsService.findManyByIds(productIds);
        const productMap = new Map(products.map((p: any) => [p._id.toString(), p]));

        let subtotal = 0;
        const sanitizedItems = dto.items.map((item) => {
            const product: any = productMap.get(item.productId);
            if (!product) {
                throw new BadRequestException(`Produit introuvable: ${item.productId}`);
            }

            // Determine unit price.
            let unitPrice: number | undefined;
            if (item.variantId) {
                const variant = (product.variants || []).find((v: any) => v?._id?.toString?.() === item.variantId || v?.sku === item.variantId);
                if (!variant) {
                    throw new BadRequestException(`Variante introuvable pour le produit ${item.productId}`);
                }
                unitPrice = Number(variant.price);
            } else if (product.price !== undefined && product.price !== null) {
                unitPrice = Number(product.price);
            } else if (Array.isArray(product.variants) && product.variants.length > 0) {
                // Fallback: pick the cheapest variant if no variantId was provided.
                unitPrice = Math.min(...product.variants.map((v: any) => Number(v.price)));
            }

            if (unitPrice === undefined || Number.isNaN(unitPrice)) {
                throw new BadRequestException(`Prix invalide pour le produit ${item.productId}`);
            }

            const qty = Number(item.qty);
            if (!Number.isFinite(qty) || qty < 1) {
                throw new BadRequestException('Quantité invalide');
            }

            subtotal += unitPrice * qty;

            return {
                productId: item.productId,
                variantId: item.variantId,
                productName: product.name,
                variantLabel: item.variantLabel,
                personalization: product.isPersonalizable ? item.personalization?.trim() || undefined : undefined,
                qty,
                unitPrice,
            };
        });

        const shippingFee = Number(dto.shippingFee ?? 0);
        // Le site n'applique aucune remise : un montant envoyé par le navigateur ne baisse jamais le prix.
        const discount = 0;
        const payable = Math.max(0, subtotal + shippingFee - discount);

        // Parrainage : un code invalide ou un auto-parrainage n'empêche jamais la commande.
        const referrer = await this.referralsService.resolveReferrer(dto.referralCode, {
            userId: dto.userId,
            email: dto.shippingAddress?.email,
            phone: dto.shippingAddress?.phone,
        });

        // Avoir : réservé côté serveur, plafonné au solde et au montant à payer.
        let creditUsed = 0;
        let creditTx: any = null;
        if (dto.userId && dto.creditToUse && dto.creditToUse > 0) {
            const reserved = await this.referralsService.reserveCredit(dto.userId, dto.creditToUse, payable);
            creditUsed = reserved.amount;
            creditTx = reserved.tx;
        }
        const totalAmount = payable - creditUsed;
        const fullyCovered = creditUsed > 0 && totalAmount === 0;

        const { referralCode: _rc, creditToUse: _ctu, ...orderData } = dto;
        let order: OrderDocument;
        try {
            order = await this.orderModel.create({
                ...orderData,
                items: sanitizedItems,
                subtotal,
                discount,
                totalAmount,
                creditUsed,
                ...(referrer ? { referralCode: referrer.referralCode, referrerId: referrer._id } : {}),
                ...(fullyCovered ? { isPaid: true, status: OrderStatus.CONFIRMED, paymentRef: 'CREDIT' } : {}),
            });
        } catch (err) {
            if (creditUsed > 0 && dto.userId) await this.referralsService.releaseCredit(dto.userId, creditUsed);
            throw err;
        }

        if (creditTx) await this.referralsService.attachTransactionToOrder(creditTx._id, order._id);
        if (fullyCovered) await this.referralsService.onOrderUpdated(order._id.toString());
        return order;
    }

    async findMyOrders(userId: string) {
        return this.orderModel
            .find({ userId })
            .sort({ createdAt: -1 })
            .exec();
    }

    async findOne(id: string, userId?: string, canSeeAll = false): Promise<OrderDocument> {
        const order = await this.orderModel.findById(id).exec();
        if (!order) throw new NotFoundException('Commande non trouvée');
        if (!canSeeAll && order.userId?.toString() !== userId) {
            throw new ForbiddenException('Accès interdit');
        }
        return order;
    }

    // ── Admin ──────────────────────────────────────────────────────────────────
    async findAll(filters: { status?: string; page?: number; limit?: number }) {
        const { status, page = 1, limit = 20 } = filters;
        const filter: Record<string, any> = {};
        if (status) filter.status = status;

        const [data, total] = await Promise.all([
            this.orderModel
                .find(filter)
                .populate('userId', 'email profile')
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .exec(),
            this.orderModel.countDocuments(filter),
        ]);

        return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
    }

    async updateStatus(id: string, status: OrderStatus): Promise<OrderDocument> {
        const order = await this.orderModel
            .findByIdAndUpdate(id, { status }, { new: true })
            .exec();
        if (!order) throw new NotFoundException('Commande non trouvée');
        await this.referralsService.onOrderUpdated(id);
        return order;
    }

    async addTracking(id: string, trackingNumber: string): Promise<OrderDocument> {
        const order = await this.orderModel
            .findByIdAndUpdate(id, { trackingNumber, status: OrderStatus.SHIPPED }, { new: true })
            .populate('userId', 'email profile')
            .exec();
        
        if (!order) throw new NotFoundException('Commande non trouvée');

        // Notify client
        const userEmail = (order as any).userId?.email || order.shippingAddress?.email;
        const userName = (order as any).userId?.profile?.firstName || order.shippingAddress?.firstName || 'Client';
        
        if (userEmail) {
            this.mailsService.sendOrderShipped(
              userEmail, 
              userName, 
              order._id.toString().slice(-6).toUpperCase(), 
              trackingNumber
            );
        }

        return order;
    }

    async getDashboardStats() {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const [totalOrders, todayOrders, revenue, pendingOrders] = await Promise.all([
            this.orderModel.countDocuments(),
            this.orderModel.countDocuments({ createdAt: { $gte: today } }),
            this.orderModel.aggregate([
                { $match: { isPaid: true } },
                { $group: { _id: null, total: { $sum: '$totalAmount' } } },
            ]),
            this.orderModel.countDocuments({ status: OrderStatus.PENDING }),
        ]);

        return {
            totalOrders,
            todayOrders,
            totalRevenue: revenue[0]?.total ?? 0,
            pendingOrders,
        };
    }

    // ── Paiement SasPay ────────────────────────────────────────────────────────
    async getForPayment(orderId: string): Promise<OrderDocument> {
        const order = mongoose.isValidObjectId(orderId) ? await this.orderModel.findById(orderId).exec() : null;
        if (!order) throw new NotFoundException('Commande non trouvée');
        return order;
    }

    /** Enregistre une session, sauf si une autre a remplacé `previousSessionId` entre-temps. */
    async attachSaspaySession(
        orderId: string,
        previousSessionId: string | undefined,
        session: { id: string; checkoutUrl: string },
    ): Promise<boolean> {
        const now = new Date();
        const result = await this.orderModel.updateOne(
            { _id: orderId, isPaid: false, 'saspay.sessionId': previousSessionId ?? { $exists: false } },
            {
                paymentMethod: PaymentMethod.SASPAY,
                saspay: { sessionId: session.id, checkoutUrl: session.checkoutUrl, status: 'PENDING', createdAt: now, checkedAt: now },
            },
        ).exec();
        return result.modifiedCount === 1;
    }

    /** Commandes dont la page de paiement est encore ouverte, les moins récemment vérifiées d'abord. */
    async findOpenSaspayOrders(since: Date, limit: number): Promise<OrderDocument[]> {
        return this.orderModel
            .find({ isPaid: false, 'saspay.status': 'PENDING', 'saspay.createdAt': { $gte: since } })
            .sort({ 'saspay.checkedAt': 1 })
            .limit(limit)
            .exec();
    }

    async updateSaspayStatus(
        orderId: string,
        sessionId: string,
        remote: { status: string; transactionId?: string; transactionStatus?: string },
    ): Promise<OrderDocument> {
        await this.orderModel.updateOne(
            { _id: orderId, isPaid: false, 'saspay.sessionId': sessionId },
            {
                $set: {
                    'saspay.checkedAt': new Date(),
                    // Une session PAID sans transaction réussie reste ouverte, pour être relue.
                    'saspay.status': ['EXPIRED', 'CANCELLED'].includes(remote.status) ? remote.status : 'PENDING',
                    ...(remote.transactionId ? { 'saspay.transactionId': remote.transactionId } : {}),
                    ...(remote.transactionStatus ? { 'saspay.transactionStatus': remote.transactionStatus } : {}),
                },
            },
        ).exec();
        return this.getForPayment(orderId);
    }

    /** Marque la commande payée depuis la page SasPay. */
    async markPaidWithSaspay(
        orderId: string,
        sessionId: string,
        remote: { transactionId?: string; transactionReference?: string },
    ): Promise<OrderDocument> {
        const sessionPaid = {
            'saspay.status': 'PAID',
            'saspay.transactionStatus': 'SUCCESS',
            'saspay.checkedAt': new Date(),
            ...(remote.transactionId ? { 'saspay.transactionId': remote.transactionId } : {}),
        };
        await this.orderModel.updateOne({ _id: orderId, 'saspay.sessionId': sessionId }, { $set: sessionPaid }).exec();
        return this.markPaid(orderId, remote.transactionReference || remote.transactionId || sessionId);
    }

    /** Valide une commande une seule fois, même si plusieurs vérifications aboutissent ensemble. */
    private async markPaid(orderId: string, paymentRef: string): Promise<OrderDocument> {
        const updated = await this.orderModel
            .findOneAndUpdate({ _id: orderId, isPaid: false }, { $set: { isPaid: true, paymentRef } }, { new: true })
            .populate('userId', 'email profile')
            .exec();
        if (!updated) return this.getForPayment(orderId);

        // Une commande annulée puis payée reste annulée : le paiement apparaît dans l'admin, à rembourser.
        await this.orderModel.updateOne(
            { _id: orderId, status: OrderStatus.PENDING },
            { status: OrderStatus.CONFIRMED },
        ).exec();

        const userEmail = (updated as any).userId?.email || updated.shippingAddress?.email;
        const userName = (updated as any).userId?.profile?.firstName || updated.shippingAddress?.firstName || 'Client';
        if (userEmail && updated.status === OrderStatus.PENDING) {
            void this.mailsService.sendOrderConfirmation(userEmail, userName, orderId.slice(-6).toUpperCase(), updated.totalAmount);
        }

        await this.referralsService.onOrderUpdated(orderId);
        return this.getForPayment(orderId);
    }

    // Paiement sans quitter le site

    /** Ajoute une tentative, sauf si la commande est réglée ou si une demande récente attend encore. */
    async addSaspayAttempt(
        orderId: string,
        attempt: { key: string; network: string; phone: string },
        blockedSince: Date,
    ): Promise<boolean> {
        const now = new Date();
        const result = await this.orderModel.updateOne(
            {
                _id: orderId,
                isPaid: false,
                status: OrderStatus.PENDING,
                saspayAttempts: { $not: { $elemMatch: { status: { $in: OPEN_ATTEMPT }, createdAt: { $gt: blockedSince } } } },
            },
            {
                $set: { paymentMethod: PaymentMethod.SASPAY },
                $push: { saspayAttempts: { ...attempt, status: 'SENDING', createdAt: now, checkedAt: now } },
            },
        ).exec();
        return result.modifiedCount === 1;
    }

    async updateSaspayAttempt(orderId: string, key: string, changes: Partial<SaspayAttempt>): Promise<OrderDocument> {
        const set = Object.fromEntries(
            Object.entries({ checkedAt: new Date(), ...changes })
                .filter(([, value]) => value !== undefined)
                .map(([field, value]) => [`saspayAttempts.$.${field}`, value]),
        );
        // Un paiement réussi ne redevient jamais « en attente ».
        await this.orderModel.updateOne(
            { _id: orderId, saspayAttempts: { $elemMatch: { key, status: { $ne: 'SUCCESS' } } } },
            { $set: set },
        ).exec();
        return this.getForPayment(orderId);
    }

    async markPaidWithAttempt(
        orderId: string,
        attempt: { key: string; paymentId?: string },
        remote: { reference?: string; debitedAmount?: number },
    ): Promise<OrderDocument> {
        await this.updateSaspayAttempt(orderId, attempt.key, { status: 'SUCCESS', debitedAmount: remote.debitedAmount });
        return this.markPaid(orderId, remote.reference || attempt.paymentId || attempt.key);
    }

    /** Demandes envoyées à un numéro depuis une date, toutes commandes confondues. */
    async countSaspayAttempts(phone: string, since: Date): Promise<number> {
        const [row] = await this.orderModel.aggregate([
            { $match: { saspayAttempts: { $elemMatch: { phone, createdAt: { $gte: since } } } } },
            { $unwind: '$saspayAttempts' },
            { $match: { 'saspayAttempts.phone': phone, 'saspayAttempts.createdAt': { $gte: since } } },
            { $count: 'total' },
        ]).exec();
        return row?.total ?? 0;
    }

    /** Commandes dont une demande attend encore, même déjà réglées autrement : un second débit doit se voir. */
    async findOpenSaspayAttempts(since: Date, limit: number): Promise<OrderDocument[]> {
        return this.orderModel
            .find({ saspayAttempts: { $elemMatch: { status: 'PENDING', createdAt: { $gte: since } } } })
            .sort({ 'saspayAttempts.checkedAt': 1 })
            .limit(limit)
            .exec();
    }

    async isSaspayPaymentKnown(paymentId: string): Promise<boolean> {
        return !!(await this.orderModel.exists({
            $or: [{ 'saspayAttempts.paymentId': paymentId }, { 'saspay.transactionId': paymentId }],
        }));
    }

    /** Tentative dont la réponse de SasPay s'est perdue, pour ce numéro et ce montant. */
    async findLostSaspayAttempt(phone: string, network: string, amount: number, since: Date) {
        const order = await this.orderModel
            .findOne({
                totalAmount: amount,
                saspayAttempts: { $elemMatch: { phone, network, status: 'SENDING', createdAt: { $gte: since } } },
            })
            .sort({ createdAt: -1 })
            .exec();
        const attempt = order?.saspayAttempts.find((a) => a.phone === phone && a.network === network && a.status === 'SENDING');
        return order && attempt ? { order, attempt } : null;
    }

    async setSaspayNetwork(transactionId: string, network: string): Promise<void> {
        await this.orderModel.updateOne({ 'saspay.transactionId': transactionId }, { 'saspay.network': network }).exec();
    }
}
