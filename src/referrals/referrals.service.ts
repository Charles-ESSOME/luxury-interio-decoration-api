import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User, UserDocument } from '../users/schemas/user.schema';
import { Order, OrderDocument, OrderStatus } from '../orders/schemas/order.schema';
import { MailsService } from '../mails/mails.service';
import { Referral, ReferralDocument, ReferralStatus } from './schemas/referral.schema';
import {
    CreditTransaction,
    CreditTransactionDocument,
    CreditTransactionType,
} from './schemas/credit-transaction.schema';
import { ReferralSettings, ReferralSettingsDocument } from './schemas/referral-settings.schema';
import { buildReferralCode, normalizeReferralCode } from './referral-code.util';
import { UpdateReferralSettingsDto } from './dto/referral.dto';

export interface BuyerInfo {
    userId?: string;
    email?: string;
    phone?: string;
}

const DEAD_STATUSES = [OrderStatus.CANCELLED, OrderStatus.REFUNDED];

const normPhone = (p?: string) => (p || '').replace(/[^0-9]/g, '');
const normEmail = (e?: string) => (e || '').trim().toLowerCase();

@Injectable()
export class ReferralsService {
    private readonly logger = new Logger(ReferralsService.name);

    constructor(
        @InjectModel(User.name) private userModel: Model<UserDocument>,
        @InjectModel(Order.name) private orderModel: Model<OrderDocument>,
        @InjectModel(Referral.name) private referralModel: Model<ReferralDocument>,
        @InjectModel(CreditTransaction.name) private txModel: Model<CreditTransactionDocument>,
        @InjectModel(ReferralSettings.name) private settingsModel: Model<ReferralSettingsDocument>,
        private mailsService: MailsService,
    ) { }

    // ── Réglages ───────────────────────────────────────────────────────────────
    async getSettings(): Promise<ReferralSettingsDocument> {
        return this.settingsModel
            .findOneAndUpdate({ key: 'default' }, { $setOnInsert: { key: 'default' } }, { upsert: true, new: true })
            .exec() as Promise<ReferralSettingsDocument>;
    }

    async getPublicSettings() {
        const s = await this.getSettings();
        return { enabled: s.enabled, bonusPercent: s.bonusPercent, trackingDays: s.trackingDays };
    }

    async updateSettings(dto: UpdateReferralSettingsDto) {
        await this.getSettings();
        return this.settingsModel.findOneAndUpdate({ key: 'default' }, dto, { new: true }).exec();
    }

    // ── Codes ──────────────────────────────────────────────────────────────────
    /** Retourne le code du client, en le générant s'il n'en a pas encore. */
    async ensureCode(userId: string): Promise<UserDocument> {
        const user = await this.userModel.findById(userId).exec();
        if (!user) throw new NotFoundException('Utilisateur non trouvé');
        if (user.referralCode) return user;

        for (let attempt = 0; attempt < 8; attempt++) {
            const code = buildReferralCode(user.profile?.firstName);
            try {
                const updated = await this.userModel
                    .findOneAndUpdate(
                        { _id: user._id, referralCode: { $exists: false } },
                        { referralCode: code },
                        { new: true },
                    )
                    .exec();
                return updated ?? ((await this.userModel.findById(userId).exec()) as UserDocument);
            } catch (err: any) {
                if (err?.code !== 11000) throw err; // collision de code : on réessaie
            }
        }
        throw new BadRequestException('Impossible de générer un code de parrainage');
    }

    /**
     * Retrouve le parrain d'un acheteur. Renvoie null si le code est inconnu,
     * désactivé, si le programme est coupé ou en cas d'auto-parrainage.
     * Un filleul déjà rattaché garde son premier parrain.
     */
    async resolveReferrer(code: string | undefined, buyer: BuyerInfo): Promise<UserDocument | null> {
        const settings = await this.getSettings();
        if (!settings.enabled) return null;

        const buyerUser = buyer.userId ? await this.userModel.findById(buyer.userId).exec() : null;

        let referrer: UserDocument | null = null;
        if (buyerUser?.referredBy) {
            referrer = await this.userModel.findById(buyerUser.referredBy).exec();
        } else if (code) {
            referrer = await this.userModel.findOne({ referralCode: normalizeReferralCode(code) }).exec();
        }
        if (!referrer || !referrer.isActive || !referrer.referralActive) return null;

        // Auto-parrainage : même compte, même e-mail ou même téléphone.
        if (buyerUser && buyerUser._id.equals(referrer._id)) return null;
        const email = normEmail(buyer.email) || normEmail(buyerUser?.email);
        if (email && email === normEmail(referrer.email)) return null;
        const phone = normPhone(buyer.phone) || normPhone(buyerUser?.profile?.phone);
        const refPhone = normPhone(referrer.profile?.phone);
        if (phone && refPhone && phone === refPhone) return null;

        // Rattache le filleul à son parrain (le premier enregistré est conservé).
        if (buyerUser && !buyerUser.referredBy) {
            await this.userModel
                .updateOne(
                    { _id: buyerUser._id, referredBy: { $exists: false } },
                    { referredBy: referrer._id, referredAt: new Date() },
                )
                .exec();
        }
        return referrer;
    }

    /** Vérification publique d'un code, sans jamais lever d'erreur. */
    async checkCode(code: string, buyer: BuyerInfo) {
        const settings = await this.getSettings();
        if (!settings.enabled) return { valid: false, message: 'Le parrainage est momentanément indisponible.' };
        const referrer = await this.userModel.findOne({ referralCode: normalizeReferralCode(code) }).exec();
        if (!referrer || !referrer.isActive || !referrer.referralActive) {
            return { valid: false, message: 'Ce code de parrainage est invalide.' };
        }
        const resolved = await this.resolveReferrer(code, buyer);
        if (!resolved) {
            return { valid: false, message: 'Vous ne pouvez pas utiliser votre propre code de parrainage.' };
        }
        return {
            valid: true,
            referrerFirstName: resolved.profile?.firstName || '',
            bonusPercent: settings.bonusPercent,
            trackingDays: settings.trackingDays,
            /** Vrai si le compte connecté est désormais rattaché au parrain. */
            linked: !!buyer.userId,
        };
    }

    // ── Avoir ──────────────────────────────────────────────────────────────────
    /**
     * Modifie le solde d'avoir de façon atomique et écrit la ligne de journal.
     * Un débit est refusé si le solde est insuffisant.
     */
    async adjustBalance(
        userId: string | Types.ObjectId,
        delta: number,
        type: CreditTransactionType,
        meta: { referralId?: any; orderId?: any; note?: string; actor?: string } = {},
    ): Promise<CreditTransactionDocument> {
        const amount = Math.round(delta);
        if (!amount) throw new BadRequestException('Montant nul');
        const filter: Record<string, any> = { _id: userId };
        if (amount < 0) filter.creditBalance = { $gte: -amount };
        const user = await this.userModel.findOneAndUpdate(filter, { $inc: { creditBalance: amount } }, { new: true }).exec();
        if (!user) throw new BadRequestException('Solde d\'avoir insuffisant');
        return this.txModel.create({
            userId: user._id,
            type,
            amount,
            balanceAfter: user.creditBalance,
            referralId: meta.referralId,
            orderId: meta.orderId,
            note: meta.note,
            actor: meta.actor || 'system',
        });
    }

    /** Réserve l'avoir demandé (plafonné au solde et au montant de la commande). Renvoie le montant réservé. */
    async reserveCredit(userId: string, requested: number, maxApplicable: number) {
        const want = Math.floor(Math.min(Number(requested) || 0, maxApplicable));
        if (want <= 0) return { amount: 0, tx: null as CreditTransactionDocument | null };
        const user = await this.userModel.findById(userId).exec();
        const amount = Math.floor(Math.min(want, user?.creditBalance ?? 0));
        if (amount <= 0) return { amount: 0, tx: null };
        try {
            const tx = await this.adjustBalance(userId, -amount, CreditTransactionType.ORDER_PAYMENT, {
                note: 'Avoir utilisé au paiement',
            });
            return { amount, tx };
        } catch {
            return { amount: 0, tx: null };
        }
    }

    async attachTransactionToOrder(txId: any, orderId: any) {
        await this.txModel.updateOne({ _id: txId }, { orderId }).exec();
    }

    /** Remet l'avoir d'une réservation dont la commande n'a pas pu être créée. */
    async releaseCredit(userId: string, amount: number) {
        if (amount > 0) {
            await this.adjustBalance(userId, amount, CreditTransactionType.ORDER_REFUND, {
                note: 'Commande non créée, avoir restitué',
            });
        }
    }

    // ── Cycle de vie d'une commande parrainée ─────────────────────────────────
    /** À appeler après un paiement confirmé ou un changement de statut de commande. */
    async onOrderUpdated(orderId: string) {
        try {
            const order = await this.orderModel.findById(orderId).lean().exec();
            if (!order) return;
            if (DEAD_STATUSES.includes(order.status)) await this.refundOrderCredit(order);
            await this.syncReferral(order);
        } catch (err: any) {
            this.logger.error(`Referral sync failed for order ${orderId}: ${err?.message}`);
        }
    }

    private async refundOrderCredit(order: any) {
        if (!order.creditUsed || !order.userId) return;
        const already = await this.txModel.exists({ orderId: order._id, type: CreditTransactionType.ORDER_REFUND });
        if (already) return;
        await this.adjustBalance(order.userId, order.creditUsed, CreditTransactionType.ORDER_REFUND, {
            orderId: order._id,
            note: 'Commande annulée ou remboursée, avoir restitué',
        });
    }

    private async syncReferral(order: any) {
        if (!order.referrerId) return;
        const delivered = order.status === OrderStatus.DELIVERED;
        const dead = DEAD_STATUSES.includes(order.status);

        let referral: ReferralDocument | null = await this.referralModel.findOne({ orderId: order._id }).exec();
        if (!referral) {
            if (dead || !(order.isPaid || delivered)) return;
            referral = await this.createReferral(order);
            if (!referral) return;
        }
        if (dead && referral.status !== ReferralStatus.CANCELLED) {
            await this.cancelReferral(referral, 'Commande annulée ou remboursée', 'system');
        } else if (delivered && referral.status === ReferralStatus.PENDING) {
            await this.validateReferral(referral);
        }
    }

    private async createReferral(order: any): Promise<ReferralDocument | null> {
        const settings = await this.getSettings();
        const refereeEmail = normEmail(order.shippingAddress?.email);

        if (settings.firstOrderOnly) {
            const other = await this.referralModel
                .exists({
                    orderId: { $ne: order._id },
                    status: { $ne: ReferralStatus.CANCELLED },
                    ...(order.userId ? { refereeId: order.userId } : { refereeEmail }),
                });
            if (other) return null;
        }

        const base = Math.max(0, Number(order.totalAmount) - Number(order.shippingFee || 0));
        const bonusAmount = Math.floor((base * settings.bonusPercent) / 100);
        if (bonusAmount <= 0) return null;

        try {
            const referral = await this.referralModel.create({
                referrerId: order.referrerId,
                refereeId: order.userId,
                refereeName: `${order.shippingAddress?.firstName || ''} ${order.shippingAddress?.lastName || ''}`.trim(),
                refereeEmail,
                code: order.referralCode,
                orderId: order._id,
                orderAmount: base,
                bonusPercent: settings.bonusPercent,
                bonusAmount,
                status: ReferralStatus.PENDING,
                history: [{ status: ReferralStatus.PENDING, at: new Date(), actor: 'system', reason: 'Commande payée' }],
            });
            const referrer = await this.userModel.findById(order.referrerId).exec();
            if (referrer?.email) {
                this.mailsService.sendReferralNewOrder(
                    referrer.email,
                    referrer.profile?.firstName || 'Client',
                    order.shippingAddress?.firstName || 'Un client',
                    bonusAmount,
                );
            }
            return referral;
        } catch (err: any) {
            if (err?.code === 11000) return this.referralModel.findOne({ orderId: order._id }).exec(); // créé en parallèle
            throw err;
        }
    }

    private async validateReferral(referral: ReferralDocument) {
        const updated = await this.referralModel
            .findOneAndUpdate(
                { _id: referral._id, status: ReferralStatus.PENDING },
                {
                    status: ReferralStatus.VALIDATED,
                    $push: { history: { status: ReferralStatus.VALIDATED, at: new Date(), actor: 'system', reason: 'Commande livrée' } },
                },
                { new: true },
            )
            .exec();
        if (!updated) return; // déjà traité
        const tx = await this.adjustBalance(updated.referrerId, updated.bonusAmount, CreditTransactionType.REFERRAL_BONUS, {
            referralId: updated._id,
            orderId: updated.orderId,
            note: `Bonus de parrainage (${updated.bonusPercent} %)`,
        });
        const referrer = await this.userModel.findById(updated.referrerId).exec();
        if (referrer?.email) {
            this.mailsService.sendReferralValidated(
                referrer.email,
                referrer.profile?.firstName || 'Client',
                updated.bonusAmount,
                tx.balanceAfter,
            );
        }
    }

    private async cancelReferral(referral: ReferralDocument, reason: string, actor: string) {
        const previous = referral.status;
        const updated = await this.referralModel
            .findOneAndUpdate(
                { _id: referral._id, status: { $ne: ReferralStatus.CANCELLED } },
                {
                    status: ReferralStatus.CANCELLED,
                    $push: { history: { status: ReferralStatus.CANCELLED, at: new Date(), actor, reason } },
                },
                { new: true },
            )
            .exec();
        if (!updated) return null;
        if (previous === ReferralStatus.VALIDATED) {
            // Reprend le bonus, dans la limite du solde restant (une partie a pu être dépensée).
            const referrer = await this.userModel.findById(updated.referrerId).exec();
            const reversible = Math.min(updated.bonusAmount, referrer?.creditBalance ?? 0);
            if (reversible > 0) {
                await this.adjustBalance(updated.referrerId, -reversible, CreditTransactionType.REFERRAL_REVERSAL, {
                    referralId: updated._id,
                    orderId: updated.orderId,
                    note: reason,
                    actor,
                });
            }
        }
        return updated;
    }

    // ── Côté client ────────────────────────────────────────────────────────────
    async getMyReferralSpace(userId: string) {
        const [user, settings] = await Promise.all([this.ensureCode(userId), this.getSettings()]);
        const [referrals, transactions, linkedAccounts, linkedCount] = await Promise.all([
            this.referralModel.find({ referrerId: user._id }).sort({ createdAt: -1 }).limit(100).lean().exec(),
            this.txModel.find({ userId: user._id }).sort({ createdAt: -1 }).limit(50).lean().exec(),
            this.userModel.find({ referredBy: user._id }).select('profile referredAt createdAt')
                .sort({ referredAt: -1, createdAt: -1 }).limit(100).lean().exec(),
            this.userModel.countDocuments({ referredBy: user._id }),
        ]);
        const referrer = user.referredBy ? await this.userModel.findById(user.referredBy).exec() : null;
        const referrerUsable = settings.enabled && referrer?.isActive && referrer.referralActive;
        const ordered = new Set(
            referrals.filter((r) => r.status !== ReferralStatus.CANCELLED && r.refereeId).map((r) => String(r.refereeId)),
        );
        // Acheteurs sans compte : ils n'apparaissent que par leurs commandes.
        const guests = new Set(referrals.filter((r) => !r.refereeId).map((r) => r.refereeEmail));
        const sum = (status: ReferralStatus) =>
            referrals.filter((r) => r.status === status).reduce((t, r) => t + r.bonusAmount, 0);
        const mask = (name?: string) => {
            const [first = '', last = ''] = (name || '').split(' ');
            return `${first} ${last ? last[0] + '.' : ''}`.trim() || 'Client';
        };
        return {
            code: user.referralCode,
            /** Mon parrain : son code s'applique tout seul à mes commandes. */
            referrer: referrerUsable ? { firstName: referrer.profile?.firstName || '', code: referrer.referralCode } : null,
            active: user.referralActive,
            settings: { enabled: settings.enabled, bonusPercent: settings.bonusPercent, trackingDays: settings.trackingDays },
            creditBalance: user.creditBalance,
            totals: {
                referees: linkedCount + guests.size,
                orders: referrals.filter((r) => r.status !== ReferralStatus.CANCELLED).length,
                pending: sum(ReferralStatus.PENDING),
                validated: sum(ReferralStatus.VALIDATED),
            },
            linkedAccounts: linkedAccounts.map((u: any) => ({
                id: String(u._id),
                name: mask(`${u.profile?.firstName || ''} ${u.profile?.lastName || ''}`.trim()),
                date: u.referredAt || u.createdAt,
                hasOrdered: ordered.has(String(u._id)),
            })),
            referrals: referrals.map((r) => ({
                id: String(r._id),
                date: (r as any).createdAt,
                refereeName: mask(r.refereeName),
                orderAmount: r.orderAmount,
                bonusAmount: r.bonusAmount,
                status: r.status,
            })),
            transactions: transactions.map((t) => ({
                id: String(t._id),
                date: (t as any).createdAt,
                type: t.type,
                amount: t.amount,
                balanceAfter: t.balanceAfter,
                note: t.note,
            })),
        };
    }

    // ── Côté admin ─────────────────────────────────────────────────────────────
    private buildFilter(q: { status?: string; referrerId?: string; from?: string; to?: string }) {
        const filter: Record<string, any> = {};
        if (q.status) filter.status = q.status;
        if (q.referrerId && Types.ObjectId.isValid(q.referrerId)) filter.referrerId = new Types.ObjectId(q.referrerId);
        if (q.from || q.to) {
            filter.createdAt = {};
            if (q.from) filter.createdAt.$gte = new Date(q.from);
            if (q.to) {
                const to = new Date(q.to);
                to.setHours(23, 59, 59, 999);
                filter.createdAt.$lte = to;
            }
        }
        return filter;
    }

    async adminList(q: any, page = 1, limit = 20) {
        const filter = this.buildFilter(q);
        const [data, total] = await Promise.all([
            this.referralModel
                .find(filter)
                .populate('referrerId', 'email profile referralCode')
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean()
                .exec(),
            this.referralModel.countDocuments(filter),
        ]);
        return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
    }

    /** Tous les comptes rattachés à un parrain, même sans commande. */
    async adminLinks(page = 1, limit = 20) {
        const filter = { referredBy: { $exists: true, $ne: null } };
        const [users, total] = await Promise.all([
            this.userModel
                .find(filter)
                .select('email profile referredBy referredAt createdAt')
                .populate('referredBy', 'email profile referralCode')
                .sort({ referredAt: -1, createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean()
                .exec(),
            this.userModel.countDocuments(filter),
        ]);
        const buyers = await this.referralModel.distinct('refereeId', {
            refereeId: { $in: users.map((u) => u._id) },
            status: { $ne: ReferralStatus.CANCELLED },
        });
        const ordered = new Set(buyers.map(String));
        const name = (u: any) => `${u?.profile?.firstName || ''} ${u?.profile?.lastName || ''}`.trim() || u?.email || '';
        return {
            data: users.map((u: any) => ({
                id: String(u._id),
                name: name(u),
                email: u.email,
                date: u.referredAt || u.createdAt,
                hasOrdered: ordered.has(String(u._id)),
                referrer: u.referredBy
                    ? { id: String(u.referredBy._id), name: name(u.referredBy), code: u.referredBy.referralCode }
                    : null,
            })),
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        };
    }

    async adminExportCsv(q: any): Promise<string> {
        const rows = await this.referralModel
            .find(this.buildFilter(q))
            .populate('referrerId', 'email profile referralCode')
            .sort({ createdAt: -1 })
            .limit(10000)
            .lean()
            .exec();
        const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const header = ['Date', 'Parrain', 'Email parrain', 'Code', 'Filleul', 'Email filleul', 'Commande', 'Montant', 'Bonus', 'Statut'];
        const lines = rows.map((r: any) =>
            [
                new Date(r.createdAt).toISOString().slice(0, 10),
                `${r.referrerId?.profile?.firstName || ''} ${r.referrerId?.profile?.lastName || ''}`.trim(),
                r.referrerId?.email,
                r.code,
                r.refereeName,
                r.refereeEmail,
                String(r.orderId).slice(-6).toUpperCase(),
                r.orderAmount,
                r.bonusAmount,
                r.status,
            ].map(esc).join(','),
        );
        return '\ufeff' + [header.map(esc).join(','), ...lines].join('\n');
    }

    async adminStats() {
        const monthStart = new Date();
        monthStart.setDate(1);
        monthStart.setHours(0, 0, 0, 0);
        const notCancelled = { status: { $ne: ReferralStatus.CANCELLED } };

        const [month, pending, validated, credit, top] = await Promise.all([
            this.referralModel.aggregate([
                { $match: { ...notCancelled, createdAt: { $gte: monthStart } } },
                { $group: { _id: null, revenue: { $sum: '$orderAmount' }, count: { $sum: 1 } } },
            ]),
            this.referralModel.aggregate([
                { $match: { status: ReferralStatus.PENDING } },
                { $group: { _id: null, total: { $sum: '$bonusAmount' }, count: { $sum: 1 } } },
            ]),
            this.referralModel.aggregate([
                { $match: { status: ReferralStatus.VALIDATED } },
                { $group: { _id: null, total: { $sum: '$bonusAmount' }, count: { $sum: 1 } } },
            ]),
            this.userModel.aggregate([{ $group: { _id: null, total: { $sum: '$creditBalance' } } }]),
            this.referralModel.aggregate([
                { $match: notCancelled },
                {
                    $group: {
                        _id: '$referrerId',
                        orders: { $sum: 1 },
                        revenue: { $sum: '$orderAmount' },
                        bonus: { $sum: '$bonusAmount' },
                    },
                },
                { $sort: { orders: -1, revenue: -1 } },
                { $limit: 5 },
                { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
                { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
                {
                    $project: {
                        orders: 1, revenue: 1, bonus: 1,
                        email: '$user.email',
                        firstName: '$user.profile.firstName',
                        lastName: '$user.profile.lastName',
                        referralCode: '$user.referralCode',
                    },
                },
            ]),
        ]);
        return {
            monthRevenue: month[0]?.revenue ?? 0,
            monthOrders: month[0]?.count ?? 0,
            pendingBonus: pending[0]?.total ?? 0,
            pendingCount: pending[0]?.count ?? 0,
            validatedBonus: validated[0]?.total ?? 0,
            validatedCount: validated[0]?.count ?? 0,
            creditOutstanding: credit[0]?.total ?? 0,
            topReferrers: top.map((t: any) => ({
                id: String(t._id),
                name: `${t.firstName || ''} ${t.lastName || ''}`.trim() || t.email,
                email: t.email,
                code: t.referralCode,
                orders: t.orders,
                revenue: t.revenue,
                bonus: t.bonus,
            })),
        };
    }

    async adminReferrerDetail(userId: string) {
        const user = await this.userModel.findById(userId).lean().exec();
        if (!user) throw new NotFoundException('Parrain non trouvé');
        const [referrals, transactions, referredCount] = await Promise.all([
            this.referralModel.find({ referrerId: user._id }).sort({ createdAt: -1 }).limit(200).lean().exec(),
            this.txModel.find({ userId: user._id }).sort({ createdAt: -1 }).limit(200).lean().exec(),
            this.userModel.countDocuments({ referredBy: user._id }),
        ]);
        const sum = (s: ReferralStatus) => referrals.filter((r) => r.status === s).reduce((t, r) => t + r.bonusAmount, 0);
        return {
            user: {
                id: String(user._id),
                email: user.email,
                profile: user.profile,
                referralCode: user.referralCode,
                referralActive: user.referralActive,
                creditBalance: user.creditBalance ?? 0,
            },
            referredAccounts: referredCount,
            totals: {
                pending: sum(ReferralStatus.PENDING),
                validated: sum(ReferralStatus.VALIDATED),
                cancelled: sum(ReferralStatus.CANCELLED),
            },
            referrals,
            transactions,
        };
    }

    async adminCancel(id: string, reason: string, adminId: string) {
        const referral = await this.referralModel.findById(id).exec();
        if (!referral) throw new NotFoundException('Parrainage non trouvé');
        if (referral.status === ReferralStatus.CANCELLED) throw new BadRequestException('Parrainage déjà annulé');
        return this.cancelReferral(referral, reason, adminId);
    }

    async adminAdjustCredit(userId: string, amount: number, reason: string, adminId: string) {
        const tx = await this.adjustBalance(userId, amount, CreditTransactionType.ADMIN_ADJUSTMENT, {
            note: reason,
            actor: adminId,
        });
        return { balance: tx.balanceAfter, transaction: tx };
    }

    async adminSetCodeActive(userId: string, active: boolean) {
        const user = await this.userModel
            .findByIdAndUpdate(userId, { referralActive: active }, { new: true })
            .exec();
        if (!user) throw new NotFoundException('Utilisateur non trouvé');
        return { id: String(user._id), referralActive: user.referralActive };
    }
}
