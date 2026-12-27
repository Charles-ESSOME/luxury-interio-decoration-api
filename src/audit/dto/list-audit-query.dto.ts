import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsMongoId, IsOptional, Max, Min } from 'class-validator';
import { AuditAction } from '../schemas/audit-log.schema';

export class ListAuditQueryDto {
    @IsOptional() @IsEnum(AuditAction)
    action?: AuditAction;

    @IsOptional() @IsMongoId()
    actorId?: string;

    @IsOptional() @IsMongoId()
    targetId?: string;

    @IsOptional() @Type(() => Number) @IsInt() @Min(1)
    page = 1;

    @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
    limit = 20;
}
