import { ValidationPipe } from '@nestjs/common';
import { PagedReferralsQueryDto } from './dto/referral.dto';

describe('PagedReferralsQueryDto', () => {
    // Mêmes réglages que main.ts : un paramètre non déclaré est refusé.
    const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
    const parse = (value: any) => pipe.transform(value, { type: 'query', metatype: PagedReferralsQueryDto });

    it('accepts the parameters sent by the admin list', async () => {
        await expect(parse({ page: '2', limit: '20', status: 'pending' }))
            .resolves.toMatchObject({ page: 2, limit: 20, status: 'pending' });
    });

    it('has defaults and bounds', async () => {
        await expect(parse({})).resolves.toMatchObject({ page: 1, limit: 20 });
        await expect(parse({ limit: '1000' })).rejects.toThrow();
        await expect(parse({ page: '0' })).rejects.toThrow();
    });
});
