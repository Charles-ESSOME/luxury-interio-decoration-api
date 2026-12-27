import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type AuditLogDocument = AuditLog & Document;

export enum AuditAction {
    USER_CREATED = 'user.created',
    USER_UPDATED = 'user.updated',
    USER_ROLE_CHANGED = 'user.role_changed',
    USER_SUSPENDED = 'user.suspended',
    USER_REACTIVATED = 'user.reactivated',
    USER_SESSIONS_REVOKED = 'user.sessions_revoked',
    USER_ACCESS_LINK_SENT = 'user.access_link_sent',
    USERS_EXPORTED = 'users.exported',
}

/** Trace d'une action de l'équipe. Les noms sont copiés pour rester lisibles si le compte change. */
@Schema({ timestamps: { createdAt: true, updatedAt: false } })
export class AuditLog {
    @Prop({ type: Types.ObjectId, ref: 'User', required: true })
    actorId: Types.ObjectId;

    @Prop({ required: true })
    actorName: string;

    @Prop({ type: String, enum: AuditAction, required: true })
    action: AuditAction;

    @Prop({ type: Types.ObjectId, ref: 'User' })
    targetId?: Types.ObjectId;

    @Prop()
    targetName?: string;

    @Prop({ type: Object })
    details?: Record<string, unknown>;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ targetId: 1, createdAt: -1 });
