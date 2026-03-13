import { Module } from '@nestjs/common';
import { ContactController } from './contact.controller';
import { MailsModule } from '../mails/mails.module';

@Module({
    imports: [MailsModule],
    controllers: [ContactController],
})
export class ContactModule { }
