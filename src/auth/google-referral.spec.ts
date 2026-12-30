import { GoogleStartGuard } from '../common/guards/google-start.guard';
import { cleanReferralCode } from '../referrals/referral-code.util';
import { AuthService } from './auth.service';

const ctx = (query: any) => ({ switchToHttp: () => ({ getRequest: () => ({ query }) }) }) as any;

describe('Inscription Google et parrainage', () => {
    it('transmet le code à Google, et rien quand il est absent ou douteux', () => {
        const guard = new GoogleStartGuard();
        expect(guard.getAuthenticateOptions(ctx({ ref: 'marie-7k2p' }))).toEqual({ state: 'MARIE-7K2P' });
        expect(guard.getAuthenticateOptions(ctx({}))).toEqual({});
        expect(cleanReferralCode('<script>')).toBeUndefined();
        expect(cleanReferralCode(['A', 'B'])).toBeUndefined();
    });

    const build = (resolveReferrer: jest.Mock) => {
        const user = { _id: 'u1', email: 'paul@example.com', role: 'client', isActive: true };
        const model: any = { findOne: async () => null, create: async () => user, updateOne: async () => ({}) };
        return new AuthService(model, { sign: () => 't' } as any, { get: () => 'x' } as any, {} as any, { resolveReferrer } as any);
    };
    const google = { googleId: 'g', email: 'paul@example.com', firstName: 'Paul', lastName: 'Ndi' };

    it('rattache le nouveau compte au parrain', async () => {
        const resolve = jest.fn().mockResolvedValue({});
        await build(resolve).loginWithGoogle(google, 'MARIE-7K2P');
        expect(resolve).toHaveBeenCalledWith('MARIE-7K2P', { userId: 'u1', email: 'paul@example.com' });
    });

    it('connecte le client même si le parrainage échoue', async () => {
        const res = await build(jest.fn().mockRejectedValue(new Error('base'))).loginWithGoogle(google, 'MARIE-7K2P');
        expect(res.accessToken).toBe('t');
    });
});
