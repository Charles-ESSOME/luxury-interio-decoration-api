import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import { Booking, BookingDocument } from '../bookings/schemas/booking.schema';
import { Product, ProductDocument } from '../products/schemas/product.schema';

@Injectable()
export class AdminService {
    private readonly logger = new Logger(AdminService.name);

    constructor(
        @InjectModel(Order.name) private orderModel: Model<OrderDocument>,
        @InjectModel(Booking.name) private bookingModel: Model<BookingDocument>,
        @InjectModel(Product.name) private productModel: Model<ProductDocument>,
    ) { }

    async getDashboardStats() {
        const now = new Date();
        const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        try {
            // 1. Chiffre d'Affaires Total (Succeeded payments)
            const revenueStats = await this.orderModel.aggregate([
                { $match: { status: { $ne: 'cancelled' } } },
                { $group: { _id: null, total: { $sum: '$totalAmount' } } }
            ]);
            const totalRevenue = revenueStats.length > 0 ? revenueStats[0].total : 0;

            // 2. Commandes du mois en cours
            const monthlyOrders = await this.orderModel.countDocuments({
                createdAt: { $gte: firstDayOfMonth }
            });

            // 3. Réservations du mois en cours
            const monthlyBookings = await this.bookingModel.countDocuments({
                createdAt: { $gte: firstDayOfMonth }
            });

            // 4. Nombre total de produits (Catalogue)
            const totalProducts = await this.productModel.countDocuments();

            return {
                totalRevenue,
                monthlyOrders,
                monthlyBookings,
                totalProducts,
                lastUpdated: now
            };
        } catch (error) {
            this.logger.error(`Error calculating dashboard stats: ${error.message}`);
            throw error;
        }
    }
}
