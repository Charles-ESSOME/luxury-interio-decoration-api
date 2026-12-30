import {
    Injectable,
    UnauthorizedException,
    ConflictException,
    NotFoundException,
    BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { User, UserDocument, UserRole } from '../users/schemas/user.schema';
import { RegisterDto, LoginDto } from './dto/auth.dto';
import { permissionsOf } from '../common/permissions';
import { isSessionRevoked } from './session.util';
import { MailsService } from '../mails/mails.service';
import { ReferralsService } from '../referrals/referrals.service';
import { buildReferralCode, normalizeReferralCode } from '../referrals/referral-code.util';

@Injectable()
export class AuthService {
    constructor(
        @InjectModel(User.name) private userModel: Model<UserDocument>,
        private jwtService: JwtService,
        private config: ConfigService,
        private mailsService: MailsService,
        private referralsService: ReferralsService,
    ) { }

    // ── Inscription ──────────────────────────────────────────────────────────────
    async register(dto: RegisterDto) {
        const exists = await this.userModel.findOne({ email: dto.email });
        if (exists) throw new ConflictException('Email déjà utilisé');

        const passwordHash = await bcrypt.hash(dto.password, 12);

        // Parrainage : on rattache le nouveau compte au parrain si le code est valide.
        let referredBy: any;
        if (dto.referralCode) {
            const referrer = await this.userModel
                .findOne({ referralCode: normalizeReferralCode(dto.referralCode), isActive: { $ne: false }, referralActive: { $ne: false } })
                .exec();
            if (referrer && referrer.email !== dto.email.toLowerCase()) referredBy = referrer._id;
        }

        const user = await this.userModel.create({
            email: dto.email,
            passwordHash,
            referralCode: buildReferralCode(dto.firstName),
            ...(referredBy ? { referredBy, referredAt: new Date() } : {}),
            profile: {
                firstName: dto.firstName,
                lastName: dto.lastName,
                phone: dto.phone,
            },
        });

        return this.buildTokens(user);
    }

    // ── Connexion email/password ─────────────────────────────────────────────────
    async login(dto: LoginDto) {
        const user = await this.userModel
            .findOne({ email: dto.email })
            .select('+passwordHash')
            .exec();

        if (!user || !user.passwordHash) {
            throw new UnauthorizedException('Identifiants invalides');
        }
        if (!user.isActive) {
            throw new UnauthorizedException('Compte désactivé');
        }

        const valid = await bcrypt.compare(dto.password, user.passwordHash);
        if (!valid) throw new UnauthorizedException('Identifiants invalides');

        await this.userModel.updateOne({ _id: user._id }, { lastLoginAt: new Date() });
        return this.buildTokens(user);
    }

    // ── Connexion / inscription via Google OAuth ─────────────────────────────────
    async loginWithGoogle(googleUser: {
        googleId: string;
        email: string;
        firstName: string;
        lastName: string;
        avatar?: string;
    }, referralCode?: string) {
        let user = await this.userModel.findOne({ email: googleUser.email });

        if (!user) {
            // Création du compte depuis Google
            user = await this.userModel.create({
                email: googleUser.email,
                googleId: googleUser.googleId,
                profile: {
                    firstName: googleUser.firstName,
                    lastName: googleUser.lastName,
                    avatar: googleUser.avatar,
                },
            });
        } else if (!user.googleId) {
            // Lier le compte Google à l'email existant
            user.googleId = googleUser.googleId;
            if (!user.profile?.avatar && googleUser.avatar) {
                user.profile = { ...user.profile, avatar: googleUser.avatar };
            }
            await user.save();
        }

        if (referralCode && user.isActive) {
            // Rattache le compte au parrain ; un souci de parrainage ne bloque jamais la connexion.
            await this.referralsService
                .resolveReferrer(referralCode, { userId: String(user._id), email: user.email })
                .catch(() => null);
        }

        if (user.isActive) {
            await this.userModel.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() }, $unset: { invitedAt: 1 } });
        }
        return this.buildTokens(user);
    }

    // ── Refresh Token ─────────────────────────────────────────────────────────────
    async refresh(refreshToken: string) {
        try {
            const payload = this.jwtService.verify(refreshToken, {
                secret: this.config.get<string>('JWT_REFRESH_SECRET'),
            });
            const user = await this.userModel.findById(payload.sub).select('+passwordChangedAt +sessionsRevokedAt').exec();
            if (!user || !user.isActive) throw new UnauthorizedException();
            if (isSessionRevoked(payload.iat, user.passwordChangedAt, user.sessionsRevokedAt)) throw new UnauthorizedException();
            return this.buildTokens(user);
        } catch {
            throw new UnauthorizedException('Refresh token invalide ou expiré');
        }
    }

    // ── Récupérer le profil courant ───────────────────────────────────────────────
    async getProfile(userId: string) {
        const user = await this.userModel.findById(userId).exec();
        if (!user) throw new NotFoundException('Utilisateur non trouvé');
        return { ...user.toObject(), permissions: permissionsOf(user.role) };
    }

    // ── Changer son mot de passe (utilisateur connecté) ───────────────────────────
    // Les erreurs sont des 400 et non des 401 : un 401 déconnecterait l'admin.
    async changePassword(userId: string, currentPassword: string, newPassword: string) {
        const user = await this.userModel.findById(userId).select('+passwordHash').exec();
        if (!user) throw new NotFoundException('Utilisateur non trouvé');
        if (!user.passwordHash) {
            throw new BadRequestException("Ce compte n'a pas de mot de passe : utilisez « mot de passe oublié »");
        }

        const valid = await bcrypt.compare(currentPassword, user.passwordHash);
        if (!valid) throw new BadRequestException('Le mot de passe actuel est incorrect');
        if (currentPassword === newPassword) {
            throw new BadRequestException("Le nouveau mot de passe doit être différent de l'actuel");
        }

        user.passwordHash = await bcrypt.hash(newPassword, 12);
        user.passwordChangedAt = new Date();
        user.resetPasswordToken = undefined;
        user.resetPasswordExpires = undefined;
        await user.save();

        // Nouveaux jetons : cette session continue, les autres sont fermées.
        return this.buildTokens(user);
    }

    // ── Mot de passe oublié ──────────────────────────────────────────────────────
    async forgotPassword(email: string) {
        const user = await this.userModel.findOne({ email }).exec();
        if (!user) {
            // Pour des raisons de sécurité, on ne dit pas si l'email existe ou non, 
            // mais ici on peut lever une exception car c'est un flux interne.
            throw new NotFoundException('Aucun utilisateur trouvé avec cet email');
        }

        const resetToken = await this.issuePasswordToken(user, 3600000); // 1 heure

        // Envoyer l'email (on passe le token non hashé au client)
        await this.mailsService.sendPasswordReset(
            user.email,
            user.profile?.firstName || 'Client',
            resetToken
        );

        return { message: 'Email de réinitialisation envoyé' };
    }

    /** Crée un jeton à usage unique pour choisir un mot de passe ; seul son hash est stocké. */
    async issuePasswordToken(user: UserDocument, ttlMs: number): Promise<string> {
        const token = crypto.randomBytes(32).toString('hex');
        await this.userModel.updateOne({ _id: user._id }, {
            resetPasswordToken: crypto.createHash('sha256').update(token).digest('hex'),
            resetPasswordExpires: new Date(Date.now() + ttlMs),
        });
        return token;
    }

    async resetPassword(token: string, password: string) {
        const resetPasswordToken = crypto
            .createHash('sha256')
            .update(token)
            .digest('hex');

        const user = await this.userModel.findOne({
            resetPasswordToken,
            resetPasswordExpires: { $gt: new Date() },
        }).exec();

        if (!user) {
            throw new UnauthorizedException('Le jeton de réinitialisation est invalide ou a expiré');
        }

        user.passwordHash = await bcrypt.hash(password, 12);
        user.passwordChangedAt = new Date();
        user.resetPasswordToken = undefined;
        user.resetPasswordExpires = undefined;
        user.invitedAt = undefined;

        await user.save();

        return { message: 'Mot de passe mis à jour avec succès' };
    }

    // ── Méthode privée : génère access + refresh tokens ──────────────────────────
    private buildTokens(user: UserDocument) {
        const payload = { sub: user._id, email: user.email, role: user.role };

        const accessToken = this.jwtService.sign(payload, {
            secret: this.config.get<string>('JWT_ACCESS_SECRET'),
            expiresIn: this.config.get('JWT_ACCESS_EXPIRES_IN', '15m'),
        });

        const refreshToken = this.jwtService.sign(payload, {
            secret: this.config.get<string>('JWT_REFRESH_SECRET'),
            expiresIn: this.config.get('JWT_REFRESH_EXPIRES_IN', '7d'),
        });

        return {
            accessToken,
            refreshToken,
            user: {
                id: user._id,
                email: user.email,
                role: user.role,
                permissions: permissionsOf(user.role),
                profile: user.profile,
            },
        };
    }
}
