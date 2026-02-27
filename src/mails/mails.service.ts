import { Injectable, Logger } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';

@Injectable()
export class MailsService {
    private readonly logger = new Logger(MailsService.name);

    constructor(private readonly mailerService: MailerService) { }

    async sendBookingConfirmation(email: string, clientName: string, serviceName: string, date: string, time: string) {
        try {
            await this.mailerService.sendMail({
                to: email,
                subject: 'Confirmation de votre rendez-vous - Dread Locks by CM2',
                template: './booking-confirmation', // template name
                context: {
                    name: clientName,
                    service: serviceName,
                    date,
                    time,
                },
            });
            this.logger.log(`Booking confirmation email sent to ${email}`);
        } catch (error) {
            this.logger.error(`Failed to send booking confirmation email to ${email}: ${error.message}`);
            // Fallback to simple text if template fails or just log
        }
    }

    async sendOrderConfirmation(email: string, clientName: string, orderId: string, amount: number) {
        try {
            await this.mailerService.sendMail({
                to: email,
                subject: `Confirmation de votre commande #${orderId} - Dread Locks by CM2`,
                template: './order-confirmation',
                context: {
                    name: clientName,
                    orderId,
                    amount,
                },
            });
            this.logger.log(`Order confirmation email sent to ${email}`);
        } catch (error) {
            this.logger.error(`Failed to send order confirmation email to ${email}: ${error.message}`);
        }
    }
}
