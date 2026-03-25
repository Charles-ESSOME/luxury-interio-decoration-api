import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { Category, CategoryDocument } from '../categories/schemas/category.schema';
import { BlogPost, BlogPostDocument } from '../blog/schemas/blog.schema';
import { GalleryItem, GalleryDocument } from '../gallery/schemas/gallery.schema';
import { Service as CoiffureService, ServiceDocument } from '../services-coiffure/schemas/service.schema';
import { createDiacriticRegex } from '../common/utils/search.util';

export interface SearchResult {
  id: string;
  type: 'product' | 'category' | 'blog' | 'gallery' | 'service';
  title: string;
  image?: string;
  url: string;
  score: number;
}

@Injectable()
export class SearchService {
  constructor(
    @InjectModel(Product.name) private productModel: Model<ProductDocument>,
    @InjectModel(Category.name) private categoryModel: Model<CategoryDocument>,
    @InjectModel(BlogPost.name) private blogModel: Model<BlogPostDocument>,
    @InjectModel(GalleryItem.name) private galleryModel: Model<GalleryDocument>,
    @InjectModel(CoiffureService.name) private serviceModel: Model<ServiceDocument>,
  ) {}

  async globalSearch(query: string): Promise<SearchResult[]> {
    if (!query || query.trim().length < 2) return [];

    const regex = createDiacriticRegex(query.trim());

    // Effectuer les requêtes en parallèle (insensible à la casse et aux accents)
    const [products, categories, blogs, gallery, services] = await Promise.all([
      this.productModel.find({ name: { $regex: regex }, isActive: true }).limit(20).exec(),
      this.categoryModel.find({ name: { $regex: regex }, isActive: true }).limit(10).exec(),
      this.blogModel.find({ title: { $regex: regex }, isActive: true }).limit(10).exec(),
      this.galleryModel.find({ title: { $regex: regex }, isActive: true }).limit(10).exec(),
      this.serviceModel.find({ name: { $regex: regex }, isActive: true }).limit(10).exec(),
    ]);

    const results: SearchResult[] = [];

    // Formater et scorer chaque résultat
    const lowerQuery = query.toLowerCase().trim();

    const addResult = (id: any, type: SearchResult['type'], title: string, image: string | undefined, url: string) => {
      const lowerTitle = title.toLowerCase();
      let score = 0;
      
      // Scoring logique
      if (lowerTitle === lowerQuery) score = 100; // Match exact
      else if (lowerTitle.startsWith(lowerQuery)) score = 50; // Commence par
      else score = 10; // Contient
      
      // Bonus si l'accent original et la casse matchent
      if (title.includes(query)) score += 15;
      
      results.push({ id: id.toString(), type, title, image, url, score });
    };

    products.forEach(p => addResult(p._id, 'product', p.name, p.images?.[0]?.url, `/products/${p.slug}`));
    categories.forEach(c => addResult(c._id, 'category', c.name, c.image, `/products?category=${c.slug}`));
    blogs.forEach(b => addResult(b._id, 'blog', b.title, b.mainImage, `/blog/${b.slug}`));
    gallery.forEach(g => addResult(g._id, 'gallery', g.title, g.url, `/gallery`));
    services.forEach(s => addResult(s._id, 'service', s.name, s.image, `/services`));

    // Trier les résultats par score décroissant et limiter aux 15 meilleurs
    return results.sort((a, b) => b.score - a.score).slice(0, 15);
  }
}
