import { IntersectionType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class ValidateReferralCodeDto {
    @IsString()
    @MaxLength(30)
    code: string;
}

export class CancelReferralDto {
    @IsString()
    @MaxLength(300)
    reason: string;
}

export class AdjustCreditDto {
    /** Positif pour créditer, négatif pour débiter (FCFA). */
    @IsNumber()
    amount: number;

    @IsString()
    @MaxLength(300)
    reason: string;
}

export class UpdateReferralSettingsDto {
    @IsOptional() @IsBoolean()
    enabled?: boolean;

    @IsOptional() @IsNumber() @Min(0) @Max(100)
    bonusPercent?: number;

    @IsOptional() @IsBoolean()
    firstOrderOnly?: boolean;

    @IsOptional() @IsNumber() @Min(1) @Max(365)
    trackingDays?: number;
}

export class ListReferralsQueryDto {
    @IsOptional() @IsIn(['pending', 'validated', 'cancelled'])
    status?: string;

    @IsOptional() @IsString()
    referrerId?: string;

    @IsOptional() @IsString()
    from?: string;

    @IsOptional() @IsString()
    to?: string;
}

export class PaginationQueryDto {
    @IsOptional() @Type(() => Number) @IsInt() @Min(1)
    page = 1;

    @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
    limit = 20;
}

/** L'API refuse tout paramètre non déclaré : la pagination doit figurer ici. */
export class PagedReferralsQueryDto extends IntersectionType(ListReferralsQueryDto, PaginationQueryDto) { }
