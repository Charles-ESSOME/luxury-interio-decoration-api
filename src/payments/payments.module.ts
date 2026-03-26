import { Module } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { PayDunyaService } from './paydunya.service';
import { FlutterwaveService } from './flutterwave.service';
import { PaymentsController } from './payments.controller';
import { ConfigModule } from '@nestjs/config';
import { HttpModule } from '@nestjs/axios';
import { MailsModule } from '../mails/mails.module';
import { OrdersModule } from '../orders/orders.module';

@Module({
    imports: [ConfigModule, HttpModule, MailsModule, OrdersModule],
    controllers: [PaymentsController],
    providers: [PaymentsService, PayDunyaService, FlutterwaveService],
    exports: [PaymentsService, PayDunyaService, FlutterwaveService],
})
export class PaymentsModule {}
