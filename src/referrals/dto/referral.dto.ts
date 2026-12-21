import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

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
