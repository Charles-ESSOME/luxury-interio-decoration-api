import { Module } from '@nestjs/common';
import { MailerModule } from '@nestjs-modules/mailer';
import { HandlebarsAdapter } from '@nestjs-modules/mailer/dist/adapters/handlebars.adapter';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MailsService } from './mails.service';
import { join } from 'path';

@Module({
    imports: [
        MailerModule.forRootAsync({
            imports: [ConfigModule],
            useFactory: async (config: ConfigService) => ({
                transport: {
                    host: 'smtp.resend.com',
                    port: 465,
                    secure: true,
                    auth: {
                        user: 'resend',
                        pass: config.get('RESEND_API_KEY'),
                    },
                },
                defaults: {
                    from: `"Dread Locks by CM2" <${config.get('ADMIN_EMAIL_NOREPLY') || "onboarding@resend.dev"}>`,
                },
                template: {
                    dir: join(__dirname, 'templates'),
                    adapter: new HandlebarsAdapter(),
                    options: {
                        strict: true,
                    },
                },
            }),
            inject: [ConfigService],
        }),
    ],
    providers: [MailsService],
    exports: [MailsService],
})
export class MailsModule { }
