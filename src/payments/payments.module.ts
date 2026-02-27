import { Module } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { PayDunyaService } from './paydunya.service';
import { PaymentsController } from './payments.controller';
import { ConfigModule } from '@nestjs/config';
import { HttpModule } from '@nestjs/axios';
import { MailsModule } from '../mails/mails.module';

@Module({
    imports: [ConfigModule, HttpModule, MailsModule],
    controllers: [PaymentsController],
    providers: [PaymentsService, PayDunyaService],
    exports: [PaymentsService, PayDunyaService],
})
export class PaymentsModule { }
