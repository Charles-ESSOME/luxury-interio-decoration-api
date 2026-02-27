import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import mongoose from 'mongoose';
import { Product, ProductDocument } from './schemas/product.schema';
import { CreateProductDto, UpdateProductDto, QueryProductDto } from './dto/product.dto';

@Injectable()
export class ProductsService {
    constructor(
        @InjectModel(Product.name) private productModel: Model<ProductDocument>,
    ) { }

    async create(dto: CreateProductDto): Promise<ProductDocument> {
        return this.productModel.create(dto);
    }

    async findAll(query: QueryProductDto) {
        const {
            page = 1,
            limit = 12,
            category,
            minPrice,
            maxPrice,
            search,
            sort = 'createdAt',
            order = 'desc',
            featured,
        } = query;

        const filter: Record<string, any> = { isActive: true };

        if (category) filter.categoryId = category;
        if (featured !== undefined) filter.isFeatured = featured;
        if (minPrice !== undefined || maxPrice !== undefined) {
            filter.price = {};
            if (minPrice !== undefined) filter.price.$gte = minPrice;
            if (maxPrice !== undefined) filter.price.$lte = maxPrice;
        }
        if (search) filter.$text = { $search: search };

        const sortObj: Record<string, 1 | -1> = {
            [sort]: order === 'asc' ? 1 : -1,
        };

        const [data, total] = await Promise.all([
            this.productModel
                .find(filter)
                .populate('categoryId', 'name slug')
                .sort(sortObj)
                .skip((page - 1) * limit)
                .limit(limit)
                .exec(),
            this.productModel.countDocuments(filter),
        ]);

        return {
            data,
            total,
            page: Number(page),
            limit: Number(limit),
            totalPages: Math.ceil(total / limit),
        };
    }

    async findBySlug(slug: string): Promise<ProductDocument> {
        const product = await this.productModel
            .findOne({ slug, isActive: true })
            .populate('categoryId', 'name slug')
            .exec();
        if (!product) throw new NotFoundException('Produit non trouvé');
        return product;
    }

    async findById(id: string): Promise<ProductDocument> {
        const product = await this.productModel.findById(id).exec();
        if (!product) throw new NotFoundException('Produit non trouvé');
        return product;
    }

    async update(id: string, dto: UpdateProductDto): Promise<ProductDocument> {
        const product = await this.productModel
            .findByIdAndUpdate(id, dto, { new: true })
            .exec();
        if (!product) throw new NotFoundException('Produit non trouvé');
        return product;
    }

    async remove(id: string): Promise<void> {
        const result = await this.productModel.findByIdAndDelete(id).exec();
        if (!result) throw new NotFoundException('Produit non trouvé');
    }

    async getFeatured(limit = 8) {
        return this.productModel
            .find({ isActive: true, isFeatured: true })
            .populate('categoryId', 'name slug')
            .limit(limit)
            .exec();
    }
}
