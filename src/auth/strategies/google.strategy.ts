import { PassportStrategy } from '@nestjs/passport';
import { Strategy, VerifyCallback, Profile } from 'passport-google-oauth20';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
    private static readonly logger = new Logger(GoogleStrategy.name);
    private readonly enabled: boolean;

    constructor(config: ConfigService) {
        const clientID = config.get<string>('GOOGLE_CLIENT_ID');
        const clientSecret = config.get<string>('GOOGLE_CLIENT_SECRET');
        const callbackURL = config.get<string>('GOOGLE_CALLBACK_URL') || "https://ribbon-charger-establish-reflect.trycloudflare.com/auth/google/callback";

        const enabled = Boolean(clientID && clientSecret && callbackURL);

        super({
            // Allow the app to boot without Google OAuth in test/staging.
            // Endpoints will exist but will fail if used when disabled.
            clientID: clientID ?? 'disabled',
            clientSecret: clientSecret ?? 'disabled',
            callbackURL: callbackURL ?? 'http://localhost/auth/google/callback',
            scope: ['email', 'profile'],
        });

        this.enabled = enabled;
        if (!enabled) {
            GoogleStrategy.logger.warn(
                'Google OAuth is disabled (missing GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET/GOOGLE_CALLBACK_URL).',
            );
        }
    }

    async validate(
        accessToken: string,
        refreshToken: string,
        profile: Profile,
        done: VerifyCallback,
    ): Promise<any> {
        if (!this.enabled) {
            return done(new Error('Google OAuth is disabled'), false);
        }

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
