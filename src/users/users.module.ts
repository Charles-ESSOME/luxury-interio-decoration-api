import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { Booking, BookingSchema } from '../bookings/schemas/booking.schema';
import { MailsModule } from '../mails/mails.module';
import { Order, OrderSchema } from '../orders/schemas/order.schema';
import { Review, ReviewSchema } from '../reviews/schemas/review.schema';
import { UsersService } from './users.service';
import { UsersAdminService } from './users-admin.service';
import { UsersController } from './users.controller';
import { User, UserSchema } from './schemas/user.schema';

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: User.name, schema: UserSchema },
            { name: Order.name, schema: OrderSchema },
            { name: Booking.name, schema: BookingSchema },
            { name: Review.name, schema: ReviewSchema },
        ]),
        AuthModule,
        MailsModule,
        AuditModule,
    ],
    controllers: [UsersController],
    providers: [UsersService, UsersAdminService],
    exports: [UsersService],
})
export class UsersModule { }
