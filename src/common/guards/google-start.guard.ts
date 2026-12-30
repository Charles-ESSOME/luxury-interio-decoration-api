import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { cleanReferralCode } from '../../referrals/referral-code.util';

/** Départ vers Google : le code de parrainage (?ref=) voyage dans `state`, que Google renvoie tel quel. */
@Injectable()
export class GoogleStartGuard extends AuthGuard('google') {
    getAuthenticateOptions(context: ExecutionContext) {
        const state = cleanReferralCode(context.switchToHttp().getRequest().query?.ref);
        return state ? { state } : {};
    }
}
