import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { join } from 'path';
import { ServeStaticModule } from '@nestjs/serve-static';

import { AuthModule } from './auth/auth.module';
import { ProductsModule } from './products/products.module';
import { CategoriesModule } from './categories/categories.module';
import { OrdersModule } from './orders/orders.module';
import { UsersModule } from './users/users.module';
import { BookingsModule } from './bookings/bookings.module';
import { ServiceCoiffurePlaceholderModule } from './services-coiffure/services-coiffure.module';
import { ReviewsPlaceholderModule } from './reviews/reviews.module';
import { CouponsModule } from './coupons/coupons.module';
import { PaymentsModule } from './payments/payments.module';
import { MailsModule } from './mails/mails.module';
import { AdminModule } from './admin/admin.module';
import { ContactModule } from './contact/contact.module';
import { GalleryModule } from './gallery/gallery.module';
import { BlogModule } from './blog/blog.module';
import { UploadsModule } from './uploads/uploads.module';
import { SearchModule } from './search/search.module';
import { ReferralsModule } from './referrals/referrals.module';
import { LoggerMiddleware } from './common/middlewares/logger.middleware';

@Module({
  imports: [
    // ── Configuration ──────────────────────────────────────────────────────────
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // Serve static files
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'uploads'),
      serveRoot: '/uploads',
    }),

    // ── MongoDB Atlas ──────────────────────────────────────────────────────────
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        // Use env when running in Docker/VPS, fallback for local dev.
        uri: config.get<string>('MONGODB_URI', 'mongodb://localhost:27017/luxury-interior'),
        dbName: config.get<string>('DB_NAME', 'luxury-interior'),
      }),
    }),

    // ── Modules Fonctionnels ───────────────────────────────────────────────────
    AuthModule,
    UsersModule,
    ProductsModule,
    CategoriesModule,
    OrdersModule,

    // ── Phase 3/4 ────────────────────────────────────────────────────────────
    BookingsModule,
    ServiceCoiffurePlaceholderModule,
    ReviewsPlaceholderModule,
    CouponsModule,
    PaymentsModule,
    MailsModule,
    AdminModule,
    ContactModule,
    GalleryModule,
    BlogModule,
    UploadsModule,
    SearchModule,
    ReferralsModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoggerMiddleware).forRoutes('*');
  }
}
