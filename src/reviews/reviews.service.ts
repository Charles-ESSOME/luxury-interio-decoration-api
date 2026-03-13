import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Review, ReviewDocument } from './schemas/review.schema';
import { Product, ProductDocument } from '../products/schemas/product.schema';

@Injectable()
export class ReviewsService {
    constructor(
        @InjectModel(Review.name) private reviewModel: Model<ReviewDocument>,
        @InjectModel(Product.name) private productModel: Model<ProductDocument>,
    ) { }

    async create(userId: string, dto: { productId: string; rating: number; comment: string }) {
        // Vérifier que le produit existe
        const product = await this.productModel.findById(dto.productId);
        if (!product) throw new NotFoundException('Produit non trouvé');

        // Vérifier que l'utilisateur n'a pas déjà laissé un avis
        const existing = await this.reviewModel.findOne({
            userId: new Types.ObjectId(userId),
            productId: new Types.ObjectId(dto.productId),
        });
        if (existing) throw new ConflictException('Vous avez déjà laissé un avis pour ce produit');

        const review = await this.reviewModel.create({
            userId: new Types.ObjectId(userId),
            productId: new Types.ObjectId(dto.productId),
            rating: dto.rating,
            comment: dto.comment,
        });

        // Mettre à jour les stats du produit
        await this.updateProductStats(dto.productId);

        return review;
    }

    async findByProduct(productId: string, page = 1, limit = 10) {
        const filter = {
            productId: new Types.ObjectId(productId),
            isApproved: true,
        };

        const [data, total] = await Promise.all([
            this.reviewModel
                .find(filter)
                .populate('userId', 'profile.firstName profile.lastName profile.avatar')
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .exec(),
            this.reviewModel.countDocuments(filter),
        ]);

        return { data, total, page, limit };
    }

    async approve(id: string) {
        const review = await this.reviewModel
            .findByIdAndUpdate(id, { isApproved: true }, { new: true })
            .exec();
        if (!review) throw new NotFoundException('Avis non trouvé');
        await this.updateProductStats(review.productId.toString());
        return review;
    }

    async findAll(page = 1, limit = 20, approved?: boolean) {
        const filter: any = {};
        if (approved !== undefined) filter.isApproved = approved;

        const [data, total] = await Promise.all([
            this.reviewModel
                .find(filter)
                .populate('userId', 'profile.firstName profile.lastName')
                .populate('productId', 'name slug')
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .exec(),
            this.reviewModel.countDocuments(filter),
        ]);

        return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
    }

    async remove(id: string) {
        const review = await this.reviewModel.findByIdAndDelete(id).exec();
        if (!review) throw new NotFoundException('Avis non trouvé');
        await this.updateProductStats(review.productId.toString());
    }

    private async updateProductStats(productId: string) {
        const stats = await this.reviewModel.aggregate([
            { $match: { productId: new Types.ObjectId(productId), isApproved: true } },
            { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
        ]);

        const averageRating = stats[0]?.avg ?? 0;
        const reviewsCount = stats[0]?.count ?? 0;

        await this.productModel.findByIdAndUpdate(productId, {
            averageRating: Math.round(averageRating * 10) / 10,
            reviewsCount,
        });
    }
}
