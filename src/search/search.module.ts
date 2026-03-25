import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

// Import all required schemas
import { Product, ProductSchema } from '../products/schemas/product.schema';
import { Category, CategorySchema } from '../categories/schemas/category.schema';
import { BlogPost, BlogPostSchema } from '../blog/schemas/blog.schema';
import { GalleryItem, GallerySchema } from '../gallery/schemas/gallery.schema';
import { Service, ServiceSchema } from '../services-coiffure/schemas/service.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Product.name, schema: ProductSchema },
      { name: Category.name, schema: CategorySchema },
      { name: BlogPost.name, schema: BlogPostSchema },
      { name: GalleryItem.name, schema: GallerySchema },
      { name: Service.name, schema: ServiceSchema },
    ])
  ],
  controllers: [SearchController],
  providers: [SearchService]
})
export class SearchModule {}
