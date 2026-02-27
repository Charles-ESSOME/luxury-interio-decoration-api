import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import mongoose from 'mongoose';
import { Order, OrderDocument, OrderStatus } from './schemas/order.schema';

export class CreateOrderDto {
    items: Array<{
        productId: string;
        variantId?: string;
        productName: string;
        variantLabel?: string;
        qty: number;
        unitPrice: number;
    }>;
    shippingAddress: {
        firstName: string;
        lastName: string;
        street: string;
        city: string;
        country: string;
        zip?: string;
        phone: string;
    };
    subtotal: number;
    shippingFee: number;
    discount: number;
    totalAmount: number;
    paymentMethod: string;
    couponCode?: string;
    notes?: string;
    userId?: string;
}

@Injectable()
export class OrdersService {
    constructor(
        @InjectModel(Order.name) private orderModel: Model<OrderDocument>,
    ) { }

    async create(dto: CreateOrderDto): Promise<OrderDocument> {
        return this.orderModel.create(dto);
    }

    async findMyOrders(userId: string) {
        return this.orderModel
            .find({ userId })
            .sort({ createdAt: -1 })
            .exec();
    }

    async findOne(id: string, userId?: string, role?: string): Promise<OrderDocument> {
        const order = await this.orderModel.findById(id).exec();
        if (!order) throw new NotFoundException('Commande non trouvée');
        if (role !== 'admin' && order.userId?.toString() !== userId) {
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
        return order;
    }

    async addTracking(id: string, trackingNumber: string): Promise<OrderDocument> {
        const order = await this.orderModel
            .findByIdAndUpdate(id, { trackingNumber, status: OrderStatus.SHIPPED }, { new: true })
            .exec();
        if (!order) throw new NotFoundException('Commande non trouvée');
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
}
