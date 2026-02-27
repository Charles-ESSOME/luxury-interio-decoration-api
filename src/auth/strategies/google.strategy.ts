import { PassportStrategy } from '@nestjs/passport';
import { Strategy, VerifyCallback, Profile } from 'passport-google-oauth20';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
    constructor(config: ConfigService) {
        super({
            clientID: config.get<string>('GOOGLE_CLIENT_ID', 'placeholder_id'),
            clientSecret: config.get<string>('GOOGLE_CLIENT_SECRET', 'placeholder_secret'),
            callbackURL: config.get<string>(
                'GOOGLE_CALLBACK_URL',
                'http://localhost:3000/auth/google/callback',
            ),
            scope: ['email', 'profile'],
        });
    }

    async validate(
        accessToken: string,
        refreshToken: string,
        profile: Profile,
        done: VerifyCallback,
    ): Promise<any> {
        const { id, name, emails, photos } = profile;
        const user = {
            googleId: id,
            email: emails?.[0]?.value,
            firstName: name?.givenName,
            lastName: name?.familyName,
            avatar: photos?.[0]?.value,
        };
        done(null, user);
    }
}
