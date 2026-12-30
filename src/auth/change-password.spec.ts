import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { isSessionRevoked } from './session.util';

const CURRENT = 'ancien-mot-de-passe';
const NEXT = 'nouveau-mot-de-passe';

async function build(extra: any = {}) {
    const user: any = {
        _id: 'u1', email: 'admin@example.com', role: 'admin', isActive: true, profile: {},
        passwordHash: await bcrypt.hash(CURRENT, 4), save: jest.fn(), ...extra,
    };
    const query = { select: () => query, exec: () => Promise.resolve(user) };
    const config: any = { get: (key: string, def?: any) => (key.endsWith('SECRET') ? key : def) };
    const jwt = new JwtService({});
    const service = new AuthService({ findById: () => query } as any, jwt, config, {} as any, {} as any);
    return { service, user, jwt };
}

describe('AuthService.changePassword', () => {
    it('remplace le mot de passe et renvoie de nouveaux jetons', async () => {
        const { service, user } = await build();
        const res = await service.changePassword('u1', CURRENT, NEXT);
        expect(await bcrypt.compare(NEXT, user.passwordHash)).toBe(true);
        expect(user.save).toHaveBeenCalled();
        await expect(service.refresh(res.refreshToken)).resolves.toHaveProperty('accessToken');
    });

    it('refuse un mot de passe actuel incorrect sans rien modifier', async () => {
        const { service, user } = await build();
        await expect(service.changePassword('u1', 'faux', NEXT)).rejects.toThrow(BadRequestException);
        expect(user.save).not.toHaveBeenCalled();
    });

    it("refuse un nouveau mot de passe identique à l'actuel", async () => {
        const { service } = await build();
        await expect(service.changePassword('u1', CURRENT, CURRENT)).rejects.toThrow(BadRequestException);
    });

    it('ferme les sessions ouvertes avant le changement', async () => {
        const { service, jwt } = await build();
        const old = jwt.sign(
            { sub: 'u1', iat: Math.floor(Date.now() / 1000) - 60 },
            { secret: 'JWT_REFRESH_SECRET', expiresIn: '7d' },
        );
        await expect(service.refresh(old)).resolves.toHaveProperty('accessToken');
        await service.changePassword('u1', CURRENT, NEXT);
        await expect(service.refresh(old)).rejects.toThrow(UnauthorizedException);
    });
});

describe('isSessionRevoked', () => {
    const changed = new Date(1_700_000_000_900);
    it('accepte les comptes sans changement de mot de passe', () => expect(isSessionRevoked(1, undefined)).toBe(false));
    it('refuse un jeton antérieur', () => expect(isSessionRevoked(1_699_999_999, changed)).toBe(true));
    it('accepte un jeton émis dans la même seconde', () => expect(isSessionRevoked(1_700_000_000, changed)).toBe(false));
});
