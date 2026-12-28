import { ConfigService } from '@nestjs/config';
import { MailerService } from '@nestjs-modules/mailer';
import { MailsService } from './mails.service';

describe('MailsService.sendContactNotification', () => {
    const sendMail = jest.fn().mockResolvedValue({});
    const service = new MailsService(
        { sendMail } as unknown as MailerService,
        new ConfigService({ MAIL_FROM: 'boutique@example.com' }),
    );

    beforeEach(() => sendMail.mockClear());

    it('adresse la réponse au client', async () => {
        await service.sendContactNotification('Rose', 'rose@example.com', 'Coffret', 'Bonjour');
        expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({
            to: 'boutique@example.com',
            replyTo: { name: 'Rose', address: 'rose@example.com' },
        }));
    });

    it('envoie quand même le message si son adresse est invalide', async () => {
        await service.sendContactNotification('Rose', 'rose', 'Coffret', 'Bonjour');
        expect(sendMail).toHaveBeenCalledTimes(1);
        expect(sendMail.mock.calls[0][0]).not.toHaveProperty('replyTo');
    });
});
