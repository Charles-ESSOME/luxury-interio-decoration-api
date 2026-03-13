import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { GalleryItem, GalleryDocument } from './schemas/gallery.schema';

@Injectable()
export class GalleryService {
  constructor(
    @InjectModel(GalleryItem.name) private galleryModel: Model<GalleryDocument>,
  ) {}

  async findAll(onlyActive = true): Promise<GalleryItem[]> {
    const filter = onlyActive ? { isActive: true } : {};
    return this.galleryModel.find(filter).sort({ createdAt: -1 }).exec();
  }

  async findById(id: string): Promise<GalleryItem | null> {
    return this.galleryModel.findById(id).exec();
  }

  async create(createData: any): Promise<GalleryItem> {
    const newItem = new this.galleryModel(createData);
    return newItem.save();
  }

  async update(id: string, updateData: any): Promise<GalleryItem | null> {
    return this.galleryModel.findByIdAndUpdate(id, updateData, { new: true }).exec();
  }

  async delete(id: string): Promise<any> {
    return this.galleryModel.findByIdAndDelete(id).exec();
  }
}
