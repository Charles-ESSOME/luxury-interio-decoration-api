import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { AuditService, displayName } from '../audit/audit.service';
import { AuditAction } from '../audit/schemas/audit-log.schema';
import { AuthService } from '../auth/auth.service';
import { Booking, BookingDocument } from '../bookings/schemas/booking.schema';
import { hasPermission, Permission } from '../common/permissions';
import { createDiacriticRegex } from '../common/utils/search.util';
import { MailsService } from '../mails/mails.service';
import { Order, OrderDocument, OrderStatus } from '../orders/schemas/order.schema';
import { buildReferralCode } from '../referrals/referral-code.util';
import { Review, ReviewDocument } from '../reviews/schemas/review.schema';
import { AdminUpdateUserDto, CreateUserDto, UserFilterDto, UserSort } from './dto/admin-user.dto';
import { User, UserDocument, UserRole } from './schemas/user.schema';

const HIDDEN_FIELDS = '-resetPasswordToken -resetPasswordExpires -wishlist';
const INVITATION_HOURS = 72;
const RESET_HOURS = 1;
const EXPORT_LIMIT = 10000;

const SORTS: Record<UserSort, Record<string, 1 | -1>> = {
    recent: { createdAt: -1, _id: -1 },
    oldest: { createdAt: 1, _id: 1 },
    name: { 'profile.firstName': 1, 'profile.lastName': 1, _id: 1 },
    lastLogin: { lastLoginAt: -1, _id: -1 },
};

const ROLE_LABELS: Record<UserRole, string> = {
    [UserRole.CLIENT]: 'Client',
    [UserRole.ADMIN]: 'Administrateur',
    [UserRole.MANAGER]: 'Gérant',
    [UserRole.SALES]: 'Commercial',
    [UserRole.EDITOR]: 'Éditeur',
};

/**
 * Gestion des comptes par l'équipe. Trois règles valent pour toutes les actions :
 * - sans `team.manage`, les comptes de l'équipe sont invisibles et intouchables ;
 * - personne ne change son propre rôle ou statut, ce qui garantit qu'il reste un administrateur ;
 * - chaque action est notée dans le journal.
 */
@Injectable()
export class UsersAdminService {
    constructor(
        @InjectModel(User.name) private userModel: Model<UserDocument>,
        @InjectModel(Order.name) private orderModel: Model<OrderDocument>,
        @InjectModel(Booking.name) private bookingModel: Model<BookingDocument>,
        @InjectModel(Review.name) private reviewModel: Model<ReviewDocument>,
        private authService: AuthService,
        private mailsService: MailsService,
        private audit: AuditService,
        private config: ConfigService,
    ) { }

    // ── Lecture ──────────────────────────────────────────────────────────────────
    async list(actor: UserDocument, filter: UserFilterDto, page: number, limit: number) {
        const query = this.buildQuery(actor, filter);
        const [data, total] = await Promise.all([
            this.userModel
                .find(query)
                .select(HIDDEN_FIELDS)
                .sort(SORTS[filter.sort ?? 'recent'])
                .skip((page - 1) * limit)
                .limit(limit)
                .lean()
                .exec(),
            this.userModel.countDocuments(query),
        ]);
        return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
    }

    async stats(actor: UserDocument) {
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const clients = { role: UserRole.CLIENT };
        const [totalClients, newThisMonth, suspended, team] = await Promise.all([
            this.userModel.countDocuments(clients),
            this.userModel.countDocuments({ ...clients, createdAt: { $gte: monthStart } }),
            this.userModel.countDocuments({ ...clients, isActive: false }),
            hasPermission(actor, Permission.TEAM_MANAGE)
                ? this.userModel.countDocuments({ role: { $ne: UserRole.CLIENT } })
                : null,
        ]);
        return { totalClients, newThisMonth, suspended, team };
    }

    async detail(actor: UserDocument, id: string) {
        const target = await this.findTarget(actor, id);
        const byUser = { userId: target._id };
        const counted = { ...byUser, status: { $nin: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] } };

        const [spent, orders, bookings, reviews, recentOrders, recentBookings, activity] = await Promise.all([
            this.orderModel.aggregate([{ $match: counted }, { $group: { _id: null, total: { $sum: '$totalAmount' } } }]),
            this.orderModel.countDocuments(byUser),
            this.bookingModel.countDocuments(byUser),
            this.reviewModel.countDocuments(byUser),
            this.orderModel.find(byUser).select('totalAmount status createdAt').sort({ createdAt: -1 }).limit(10).lean().exec(),
            this.bookingModel
                .find(byUser)
                .select('slotDate slotTime status serviceId')
                .populate('serviceId', 'name')
                .sort({ slotDate: -1, slotTime: -1 })
                .limit(10)
                .lean()
                .exec(),
            this.audit.list({ targetId: id }, 1, 20),
        ]);

        return {
            user: this.present(target),
            stats: { orders, totalSpent: spent[0]?.total ?? 0, bookings, reviews },
            recentOrders,
            recentBookings,
            activity: activity.data,
        };
    }

    async exportCsv(actor: UserDocument, filter: UserFilterDto): Promise<string> {
        const rows = await this.userModel
            .find(this.buildQuery(actor, filter))
            .sort(SORTS[filter.sort ?? 'recent'])
            .limit(EXPORT_LIMIT)
            .lean()
            .exec();
        await this.audit.record(actor, AuditAction.USERS_EXPORTED, undefined, { count: rows.length });

        const day = (date?: Date) => (date ? new Date(date).toISOString().slice(0, 10) : '');
        const header = ['Prénom', 'Nom', 'Email', 'Téléphone', 'Rôle', 'Statut', 'Inscrit le', 'Dernière connexion', 'Avoir (FCFA)'];
        const lines = rows.map((u: any) => [
            u.profile?.firstName,
            u.profile?.lastName,
            u.email,
            u.profile?.phone,
            ROLE_LABELS[u.role as UserRole],
            u.isActive ? 'Actif' : 'Suspendu',
            day(u.createdAt),
            day(u.lastLoginAt),
            u.creditBalance ?? 0,
        ]);
        return '\ufeff' + [header, ...lines].map((line) => line.map(csvCell).join(',')).join('\n');
    }

    // ── Actions ──────────────────────────────────────────────────────────────────
    async create(actor: UserDocument, dto: CreateUserDto) {
        this.assertCanAssign(actor, dto.role);
        if (await this.userModel.exists({ email: dto.email })) {
            throw new ConflictException('Un compte existe déjà avec cet e-mail : ouvrez sa fiche pour changer son rôle');
        }

        const user = await this.userModel.create({
            email: dto.email,
            role: dto.role,
            referralCode: buildReferralCode(dto.firstName),
            invitedAt: new Date(),
            profile: { firstName: dto.firstName, lastName: dto.lastName, phone: dto.phone },
        });
        await this.audit.record(actor, AuditAction.USER_CREATED, user, { role: dto.role });
        return { user: this.present(user), ...(await this.sendInvitation(user)) };
    }

    async update(actor: UserDocument, id: string, dto: AdminUpdateUserDto) {
        const target = await this.findTarget(actor, id);
        const { adminNotes, ...profile } = dto;
        const current: Record<string, unknown> = { ...target.profile };
        const set: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(profile)) {
            if (value !== undefined && value !== current[key]) set[`profile.${key}`] = value;
        }
        if (adminNotes !== undefined && adminNotes !== (target.adminNotes ?? '')) set.adminNotes = adminNotes;
        if (!Object.keys(set).length) return this.present(target);

        const updated = await this.applyUpdate(id, { $set: set });
        // Le contenu des notes reste sur la fiche, le journal dit seulement qu'elles ont changé.
        await this.audit.record(actor, AuditAction.USER_UPDATED, updated, {
            fields: Object.keys(set).map((key) => key.replace('profile.', '')),
        });
        return this.present(updated);
    }

    async updateRole(actor: UserDocument, id: string, role: UserRole) {
        const target = await this.findTarget(actor, id);
        this.assertNotSelf(actor, target, 'rôle');
        this.assertCanAssign(actor, role);
        if (target.role === role) return this.present(target);

        const updated = await this.applyUpdate(id, { $set: { role } });
        await this.audit.record(actor, AuditAction.USER_ROLE_CHANGED, updated, { from: target.role, to: role });
        return this.present(updated);
    }

    async updateStatus(actor: UserDocument, id: string, isActive: boolean, reason?: string) {
        const target = await this.findTarget(actor, id);
        this.assertNotSelf(actor, target, 'statut');
        if (target.isActive === isActive) return this.present(target);

        const updated = await this.applyUpdate(
            id,
            isActive
                ? { $set: { isActive }, $unset: { suspendedReason: 1 } }
                // Couper aussi les sessions : sinon elles repartiraient à la réactivation.
                : { $set: { isActive, suspendedReason: reason || undefined, sessionsRevokedAt: new Date() } },
        );
        await this.audit.record(
            actor,
            isActive ? AuditAction.USER_REACTIVATED : AuditAction.USER_SUSPENDED,
            updated,
            !isActive && reason ? { reason } : undefined,
        );
        return this.present(updated);
    }

    async revokeSessions(actor: UserDocument, id: string) {
        await this.findTarget(actor, id);
        const updated = await this.applyUpdate(id, { $set: { sessionsRevokedAt: new Date() } });
        await this.audit.record(actor, AuditAction.USER_SESSIONS_REVOKED, updated);
        return { message: 'Sessions fermées' };
    }

    /**
     * Compte jamais activé : nouvelle invitation, avec le lien à transmettre soi-même au besoin.
     * Compte existant : le lien part uniquement par e-mail, sans quoi l'équipe pourrait
     * prendre la main sur le compte d'un client.
     */
    async sendAccessLink(actor: UserDocument, id: string) {
        const target = await this.findTarget(actor, id);
        if (!target.isActive) throw new ConflictException('Réactivez ce compte avant de lui envoyer un lien');

        let result: { emailSent: boolean; activationUrl?: string };
        if (target.invitedAt) {
            result = await this.sendInvitation(target);
        } else {
            const token = await this.authService.issuePasswordToken(target, RESET_HOURS * 3600000);
            result = { emailSent: await this.mailsService.sendPasswordReset(target.email, displayName(target), token) };
        }
        await this.audit.record(actor, AuditAction.USER_ACCESS_LINK_SENT, target, {
            kind: target.invitedAt ? 'invitation' : 'reset',
            emailSent: result.emailSent,
        });
        return result;
    }

    // ── Interne ──────────────────────────────────────────────────────────────────
    private buildQuery(actor: UserDocument, filter: UserFilterDto): Record<string, any> {
        const conditions: Record<string, any>[] = [];
        if (!hasPermission(actor, Permission.TEAM_MANAGE)) conditions.push({ role: UserRole.CLIENT });
        if (filter.type === 'clients') conditions.push({ role: UserRole.CLIENT });
        if (filter.type === 'team') conditions.push({ role: { $ne: UserRole.CLIENT } });
        if (filter.role) conditions.push({ role: filter.role });
        if (filter.isActive) conditions.push({ isActive: filter.isActive === 'true' });

        // Chaque mot doit être trouvé quelque part : « Marie Ndongo » cherche prénom et nom.
        for (const word of filter.search?.split(/\s+/).filter(Boolean) ?? []) {
            const regex = createDiacriticRegex(word);
            conditions.push({
                $or: ['email', 'profile.firstName', 'profile.lastName', 'profile.phone'].map((field) => ({ [field]: regex })),
            });
        }
        return conditions.length ? { $and: conditions } : {};
    }

    private async findTarget(actor: UserDocument, id: string): Promise<UserDocument> {
        const user = isValidObjectId(id)
            ? await this.userModel.findById(id).select('+suspendedReason +adminNotes').exec()
            : null;
        const visible = user && (user.role === UserRole.CLIENT || hasPermission(actor, Permission.TEAM_MANAGE));
        if (!visible) throw new NotFoundException('Utilisateur non trouvé');
        return user;
    }

    private async applyUpdate(id: string, update: Record<string, any>): Promise<UserDocument> {
        const user = await this.userModel
            .findByIdAndUpdate(id, update, { returnDocument: 'after' })
            .select('+suspendedReason +adminNotes')
            .exec();
        if (!user) throw new NotFoundException('Utilisateur non trouvé');
        return user;
    }

    private assertNotSelf(actor: UserDocument, target: UserDocument, what: string) {
        if (String(actor._id) === String(target._id)) {
            throw new ForbiddenException(`Vous ne pouvez pas modifier votre propre ${what}`);
        }
    }

    private assertCanAssign(actor: UserDocument, role: UserRole) {
        if (role !== UserRole.CLIENT && !hasPermission(actor, Permission.TEAM_MANAGE)) {
            throw new ForbiddenException("Seul un administrateur peut gérer les membres de l'équipe");
        }
    }

    private async sendInvitation(user: UserDocument) {
        const token = await this.authService.issuePasswordToken(user, INVITATION_HOURS * 3600000);
        const adminUrl = user.role === UserRole.CLIENT ? undefined : this.config.get<string>('ADMIN_URL');
        const emailSent = await this.mailsService.sendAccountInvitation(
            user.email, displayName(user), token, INVITATION_HOURS, adminUrl,
        );
        return { emailSent, activationUrl: this.mailsService.passwordUrl(token) };
    }

    /** Retire ce qui ne doit jamais sortir de l'API, même vers l'équipe. */
    private present(user: UserDocument) {
        const { passwordHash, passwordChangedAt, sessionsRevokedAt, resetPasswordToken, resetPasswordExpires, wishlist, ...rest } =
            user.toObject();
        return rest;
    }
}

/** Un tableur exécute les cellules qui commencent par = + - @ : on les neutralise, sauf les numéros. */
function csvCell(value: unknown): string {
    let text = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(text) && !/^[+-]?[\d\s().-]+$/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
}
