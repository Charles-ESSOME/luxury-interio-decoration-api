import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Product, ProductDocument } from './schemas/product.schema';
import { Category, CategoryDocument } from '../categories/schemas/category.schema';
import { CreateProductDto, UpdateProductDto, QueryProductDto } from './dto/product.dto';
import { createDiacriticRegex } from '../common/utils/search.util';

@Injectable()
export class ProductsService {
    constructor(
        @InjectModel(Product.name) private productModel: Model<ProductDocument>,
        @InjectModel(Category.name) private categoryModel: Model<CategoryDocument>,
    ) { }

    async create(dto: CreateProductDto): Promise<ProductDocument> {
        return this.productModel.create(dto);
    }

    async findAll(query: QueryProductDto) {
        const {
            page = 1,
            limit = 12,
            category,
            occasion,
            minPrice,
            maxPrice,
            search,
            sort = 'createdAt',
            order = 'desc',
            featured,
            status,
        } = query;

        let filter: Record<string, any> = {};

        if (status === 'active') {
            filter.isActive = true;
        } else if (status === 'inactive') {
            filter.isActive = false;
        } else if (status === 'all') {
            // Pas de filtre sur isActive
        } else {
            // Comportement par défaut (ex: pour le site client)
            filter.isActive = true;
        }

        if (category) {
            if (Types.ObjectId.isValid(category)) {
                filter.categoryId = { $in: [new Types.ObjectId(category), category.toString()] };
            } else {
                const cat = await this.categoryModel.findOne({ slug: category }).exec();
                if (cat) {
                    filter.categoryId = cat._id;
                } else {
                    filter.categoryId = new Types.ObjectId(); // Not found, force empty list
                }
            }
        }

        if (occasion) filter.occasions = occasion;
        if (featured !== undefined) filter.isFeatured = featured;
        if (minPrice !== undefined || maxPrice !== undefined) {
            filter.price = {};
            if (minPrice !== undefined) filter.price.$gte = minPrice;
            if (maxPrice !== undefined) filter.price.$lte = maxPrice;
        }
        if (search) filter.name = { $regex: createDiacriticRegex(search) };

        const sortObj: Record<string, 1 | -1> = {
            [sort]: order === 'asc' ? 1 : -1,
        };
        // Départage les égalités, sinon un produit peut apparaître sur deux pages et un autre sur aucune.
        if (sort !== 'createdAt') sortObj.createdAt = -1;
        sortObj._id = -1;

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
        // Use Mongoose's ObjectId type to keep typings consistent with the Model.
        const product = await this.productModel.findById(new Types.ObjectId(id)).exec();
        if (!product) throw new NotFoundException('Produit non trouvé');
        return product;
    }

    async findManyByIds(ids: string[]): Promise<ProductDocument[]> {
        const objectIds = ids
            .filter(Boolean)
            .map((id) => new Types.ObjectId(id));
        return this.productModel.find({ _id: { $in: objectIds } }).exec();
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
