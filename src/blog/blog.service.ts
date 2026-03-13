import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BlogPost, BlogPostDocument } from './schemas/blog.schema';

@Injectable()
export class BlogService {
  constructor(
    @InjectModel(BlogPost.name) private blogPostModel: Model<BlogPostDocument>,
  ) {}

  async findAll(onlyActive = true): Promise<BlogPost[]> {
    const query = onlyActive ? { isActive: true } : {};
    return this.blogPostModel.find(query).sort({ createdAt: -1 }).exec();
  }

  async findBySlug(slug: string): Promise<BlogPost> {
    const post = await this.blogPostModel.findOne({ slug, isActive: true }).exec();
    if (!post) throw new NotFoundException('Article non trouvé');
    
    // Increment views asynchronously
    this.blogPostModel.updateOne({ _id: post._id }, { $inc: { views: 1 } }).exec();
    
    return post;
  }

  async create(data: any): Promise<BlogPost> {
    const newPost = new this.blogPostModel(data);
    return newPost.save();
  }

  async update(id: string, data: any): Promise<BlogPost> {
    const updated = await this.blogPostModel
      .findByIdAndUpdate(id, data, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('Article non trouvé');
    return updated;
  }

  async remove(id: string): Promise<void> {
    const result = await this.blogPostModel.findByIdAndDelete(id).exec();
    if (!result) throw new NotFoundException('Article non trouvé');
  }
}
