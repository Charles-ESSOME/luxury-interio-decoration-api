import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Category, CategoryDocument } from './schemas/category.schema';

export class CreateCategoryDto {
    name: string;
    slug: string;
    parentId?: string;
    image?: string;
    description?: string;
    sortOrder?: number;
    isActive?: boolean;
}

@Injectable()
export class CategoriesService {
    constructor(
        @InjectModel(Category.name) private categoryModel: Model<CategoryDocument>,
    ) { }

    async findAll(onlyActive = true) {
        const query = onlyActive ? { isActive: true } : {};
        return this.categoryModel.find(query).sort({ sortOrder: 1 }).exec();
    }

    async findOne(id: string) {
        const cat = await this.categoryModel.findById(id).exec();
        if (!cat) throw new NotFoundException('Catégorie non trouvée');
        return cat;
    }

    async create(dto: CreateCategoryDto) {
        const exists = await this.categoryModel.findOne({ slug: dto.slug });
        if (exists) throw new ConflictException('Slug déjà utilisé');
        return this.categoryModel.create(dto);
    }

    async update(id: string, dto: Partial<CreateCategoryDto>) {
        const cat = await this.categoryModel.findByIdAndUpdate(id, dto, { new: true }).exec();
        if (!cat) throw new NotFoundException('Catégorie non trouvée');
        return cat;
    }

    async remove(id: string) {
        const cat = await this.categoryModel.findByIdAndDelete(id).exec();
        if (!cat) throw new NotFoundException('Catégorie non trouvée');
    }
}
