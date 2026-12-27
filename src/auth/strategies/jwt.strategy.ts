import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../../users/schemas/user.schema';
import { isSessionRevoked } from '../session.util';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
    constructor(
        config: ConfigService,
        @InjectModel(User.name) private userModel: Model<UserDocument>,
    ) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: config.get<string>('JWT_ACCESS_SECRET') ?? 'fallback_secret',
        });
    }

    async validate(payload: { sub: string; email: string; role: string; iat?: number }) {
        const user = await this.userModel.findById(payload.sub).select('+passwordChangedAt +sessionsRevokedAt').exec();
        if (!user || !user.isActive) return null;
        if (isSessionRevoked(payload.iat, user.passwordChangedAt, user.sessionsRevokedAt)) return null;
        return user;
    }
}
