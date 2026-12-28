import { Injectable, Logger } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';
import { ConfigService } from '@nestjs/config';
import { isEmail } from 'class-validator';

@Injectable()
export class MailsService {
    private readonly logger = new Logger(MailsService.name);
    private readonly frontendUrl: string;

    constructor(
        private readonly mailerService: MailerService,
        private readonly configService: ConfigService
    ) {
        this.frontendUrl = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:5300';
    }

    async sendBookingConfirmation(email: string, clientName: string, serviceName: string, date: string, time: string) {
        try {
            await this.mailerService.sendMail({
                to: email,
                subject: 'Confirmation de pré-réservation - LUNÉA',
                template: './booking-confirmation',
                context: { name: clientName, service: serviceName, date, time, frontendUrl: this.frontendUrl },
            });
            this.logger.log(`Booking pre-confirmation email sent to ${email}`);
        } catch (error) {
            this.logger.error(`Failed to send booking pre-confirmation email: ${error.message}`);
        }
    }

    async sendBookingPaymentConfirmed(email: string, clientName: string, serviceName: string, date: string, time: string, amountPaid: number, remainingAmount: number, isDeposit: boolean, txRef: string) {
        try {
            await this.mailerService.sendMail({
                to: email,
                subject: 'Paiement de réservation confirmé - LUNÉA',
                template: './booking-payment-confirmed',
                context: { name: clientName, service: serviceName, date, time, amountPaid, remainingAmount, isDeposit, txRef, frontendUrl: this.frontendUrl },
            });
            this.logger.log(`Booking payment confirmation email sent to ${email}`);
        } catch (error) {
            this.logger.error(`Failed to send booking payment confirmation email: ${error.message}`);
        }
    }

    async sendBookingRescheduled(email: string, clientName: string, serviceName: string, oldDate: string, oldTime: string, newDate: string, newTime: string) {
        try {
            await this.mailerService.sendMail({
                to: email,
                subject: 'Report de votre réservation - LUNÉA',
                template: './booking-rescheduled',
                context: { name: clientName, service: serviceName, oldDate, oldTime, newDate, newTime, frontendUrl: this.frontendUrl },
            });
            this.logger.log(`Booking rescheduled email sent to ${email}`);
        } catch (error) {
            this.logger.error(`Failed to send booking rescheduled email: ${error.message}`);
        }
    }

    async sendBookingCancelled(email: string, clientName: string, serviceName: string, date: string, time: string) {
        try {
            await this.mailerService.sendMail({
                to: email,
                subject: 'Annulation de réservation - LUNÉA',
                template: './booking-cancelled',
                context: { name: clientName, service: serviceName, date, time, frontendUrl: this.frontendUrl },
            });
            this.logger.log(`Booking cancelled email sent to ${email}`);
        } catch (error) {
            this.logger.error(`Failed to send booking cancelled email: ${error.message}`);
        }
    }

    async sendOrderConfirmation(email: string, clientName: string, orderId: string, amount: number) {
        try {
            await this.mailerService.sendMail({
                to: email,
                subject: `Confirmation de votre commande #${orderId} - LUNÉA`,
                template: './order-confirmation',
                context: { name: clientName, orderId, amount, frontendUrl: this.frontendUrl },
            });
            this.logger.log(`Order confirmation email sent to ${email}`);
        } catch (error) {
            this.logger.error(`Failed to send order confirmation email: ${error.message}`);
        }
    }

    async sendContactNotification(name: string, email: string, subject: string, message: string) {
        try {
            await this.mailerService.sendMail({
                to: this.configService.get<string>('MAIL_FROM') || 'lunea@gmail.com',
                // « Répondre » écrit au client. Une adresse invalide ferait refuser l'envoi : on l'omet.
                ...(isEmail(email) ? { replyTo: { name, address: email } } : {}),
                subject: `[Contact] ${subject} — de ${name}`,
                html: `
                    <h2>Nouveau message de contact</h2>
                    <p><strong>Nom:</strong> ${name}</p>
                    <p><strong>Email:</strong> ${email}</p>
                    <p><strong>Sujet:</strong> ${subject}</p>
                    <p><strong>Message:</strong></p>
                    <p>${message}</p>
                `,
            });
            this.logger.log(`Contact notification email sent for ${name} (${email})`);
        } catch (error) {
            this.logger.error(`Failed to send contact notification: ${error.message}`);
        }
    }

    async sendAdminCancelRequest(booking: any, reason: string) {
        try {
            const adminEmails = this.configService.get<string>('ADMIN_EMAILS') || 'jutheaucharles1@gmail.com';
            await this.mailerService.sendMail({
                to: adminEmails.split(','),
                subject: `[URGENT] Demande d'annulation - ${booking.clientName}`,
                template: './admin-cancel-request',
                context: {
                    name: booking.clientName,
                    service: (booking.serviceId as any)?.name || 'Service',
                    date: booking.slotDate,
                    time: booking.slotTime,
                    reason,
                    bookingId: booking._id,
                    frontendUrl: this.frontendUrl
                },
            });
            this.logger.log(`Admin cancellation request email sent for booking ${booking._id}`);
        } catch (error) {
            this.logger.error(`Failed to send admin cancellation request email: ${error.message}`);
        }
    }

    async sendCancelRequestReceived(email: string, clientName: string, serviceName: string, date: string, time: string) {
        try {
            await this.mailerService.sendMail({
                to: email,
                subject: "Demande d'annulation reçue - LUNÉA",
                template: './client-cancel-request-received',
                context: { name: clientName, service: serviceName, date, time, frontendUrl: this.frontendUrl },
            });
            this.logger.log(`Client cancellation request received email sent to ${email}`);
        } catch (error) {
            this.logger.error(`Failed to send client cancellation request received email: ${error.message}`);
        }
    }

    async sendOrderShipped(email: string, clientName: string, orderId: string, trackingNumber: string) {
        try {
            await this.mailerService.sendMail({
                to: email,
                subject: `Votre commande #${orderId} a été expédiée ! 🚀`,
                template: './order-shipped',
                context: { name: clientName, orderId, trackingNumber, frontendUrl: this.frontendUrl },
            });
            this.logger.log(`Order shipped email sent to ${email} for order ${orderId}`);
        } catch (error) {
            this.logger.error(`Failed to send order shipped email: ${error.message}`);
        }
    }

    async sendReferralNewOrder(email: string, clientName: string, refereeName: string, bonusAmount: number) {
        try {
            await this.mailerService.sendMail({
                to: email,
                subject: 'Une commande a été passée avec votre code de parrainage',
                template: './referral-new-order',
                context: { name: clientName, refereeName, bonusAmount, frontendUrl: this.frontendUrl },
            });
        } catch (error) {
            this.logger.error(`Failed to send referral new order email: ${error.message}`);
        }
    }

    async sendReferralValidated(email: string, clientName: string, bonusAmount: number, balance: number) {
        try {
            await this.mailerService.sendMail({
                to: email,
                subject: 'Votre bonus de parrainage est disponible',
                template: './referral-validated',
                context: { name: clientName, bonusAmount, balance, frontendUrl: this.frontendUrl },
            });
        } catch (error) {
            this.logger.error(`Failed to send referral validated email: ${error.message}`);
        }
    }

    /** Page du site où l'on choisit un mot de passe à partir d'un jeton. */
    passwordUrl(token: string): string {
        return `${this.frontendUrl}/auth/reset-password?token=${token}`;
    }

    async sendPasswordReset(email: string, clientName: string, token: string): Promise<boolean> {
        try {
            await this.mailerService.sendMail({
                to: email,
                subject: 'Réinitialisation de votre mot de passe - LUNÉA',
                template: './password-reset',
                context: { name: clientName, resetUrl: this.passwordUrl(token), frontendUrl: this.frontendUrl },
            });
            this.logger.log(`Password reset email sent to ${email}`);
            return true;
        } catch (error) {
            this.logger.error(`Failed to send password reset email: ${error.message}`);
            return false;
        }
    }

    /** `adminUrl` n'est fourni que pour un membre de l'équipe. */
    async sendAccountInvitation(email: string, name: string, token: string, validHours: number, adminUrl?: string): Promise<boolean> {
        try {
            await this.mailerService.sendMail({
                to: email,
                subject: 'Votre compte LUNÉA est prêt',
                template: './account-invitation',
                context: { name, activationUrl: this.passwordUrl(token), validHours, adminUrl: adminUrl ?? null, frontendUrl: this.frontendUrl },
            });
            this.logger.log(`Account invitation email sent to ${email}`);
            return true;
        } catch (error) {
            this.logger.error(`Failed to send account invitation email: ${error.message}`);
            return false;
        }
    }
}
