import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AuditAction, AuditLog, AuditLogDocument } from './schemas/audit-log.schema';

export interface AuditPerson {
    _id: any;
    email: string;
    profile?: { firstName?: string; lastName?: string };
}

export function displayName(user: AuditPerson): string {
    return `${user.profile?.firstName ?? ''} ${user.profile?.lastName ?? ''}`.trim() || user.email;
}

@Injectable()
export class AuditService {
    private readonly logger = new Logger(AuditService.name);

    constructor(@InjectModel(AuditLog.name) private auditModel: Model<AuditLogDocument>) { }

    /** L'action est déjà faite quand on la note : un échec ici est signalé sans la faire échouer. */
    async record(actor: AuditPerson, action: AuditAction, target?: AuditPerson, details?: Record<string, unknown>): Promise<void> {
        try {
            await this.auditModel.create({
                actorId: actor._id,
                actorName: displayName(actor),
                action,
                ...(target ? { targetId: target._id, targetName: displayName(target) } : {}),
                details,
            });
        } catch (error) {
            this.logger.error(`Failed to record ${action}: ${error.message}`);
        }
    }

    async list(filter: { action?: AuditAction; actorId?: string; targetId?: string }, page = 1, limit = 20) {
        const query: Record<string, unknown> = {};
        if (filter.action) query.action = filter.action;
        if (filter.actorId) query.actorId = new Types.ObjectId(filter.actorId);
        if (filter.targetId) query.targetId = new Types.ObjectId(filter.targetId);

        const [data, total] = await Promise.all([
            this.auditModel.find(query).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
            this.auditModel.countDocuments(query),
        ]);
        return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
    }
}
