import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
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

@Module({
  imports: [
    // ── Configuration ──────────────────────────────────────────────────────────
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // ── MongoDB Atlas ──────────────────────────────────────────────────────────
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: 'mongodb://localhost:27017',
        dbName: 'dreadlocks',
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
  ],
})
export class AppModule { }
