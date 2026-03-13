import { Controller, Post, Body } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { MailsService } from '../mails/mails.service';

@ApiTags('Contact')
@Controller('contact')
export class ContactController {
    constructor(private readonly mailsService: MailsService) { }

    @Post()
    @ApiOperation({ summary: 'Envoyer un message de contact' })
    async sendMessage(@Body() dto: {
        name: string;
        email: string;
        subject: string;
        message: string;
    }) {
        // Send notification email to admin
        await this.mailsService.sendContactNotification(
            dto.name,
            dto.email,
            dto.subject,
            dto.message,
        );

        return { success: true, message: 'Votre message a été envoyé avec succès.' };
    }
}
