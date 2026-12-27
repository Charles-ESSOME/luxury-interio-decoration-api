import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsEnum, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { UserRole } from '../schemas/user.schema';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Un filtre vide (`?role=`) équivaut à pas de filtre. */
const emptyToUndefined = ({ value }: { value: unknown }) => (value === '' ? undefined : value);

export const USER_SORTS = ['recent', 'oldest', 'name', 'lastLogin'] as const;
export type UserSort = (typeof USER_SORTS)[number];

export class UserFilterDto {
    @IsOptional() @Transform(trim) @IsString() @MaxLength(100)
    search?: string;

    @IsOptional() @Transform(emptyToUndefined) @IsEnum(UserRole)
    role?: UserRole;

    /** `team` : tous les rôles sauf client. */
    @IsOptional() @Transform(emptyToUndefined) @IsIn(['clients', 'team'])
    type?: 'clients' | 'team';

    @IsOptional() @Transform(emptyToUndefined) @IsIn(['true', 'false'])
    isActive?: 'true' | 'false';

    @IsOptional() @Transform(emptyToUndefined) @IsIn(USER_SORTS)
    sort?: UserSort;
}

export class ListUsersQueryDto extends UserFilterDto {
    @IsOptional() @Type(() => Number) @IsInt() @Min(1)
    page = 1;

    @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
    limit = 20;
}

export class CreateUserDto {
    @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
    @IsEmail({}, { message: 'Adresse e-mail invalide' })
    email: string;

    @Transform(trim) @IsString() @IsNotEmpty({ message: 'Le prénom est requis' }) @MaxLength(50)
    firstName: string;

    @Transform(trim) @IsString() @IsNotEmpty({ message: 'Le nom est requis' }) @MaxLength(50)
    lastName: string;

    @IsOptional() @Transform(trim) @IsString() @MaxLength(30)
    phone?: string;

    @IsEnum(UserRole, { message: 'Rôle inconnu' })
    role: UserRole;
}

export class AdminUpdateUserDto {
    @IsOptional() @Transform(trim) @IsString() @IsNotEmpty({ message: 'Le prénom est requis' }) @MaxLength(50)
    firstName?: string;

    @IsOptional() @Transform(trim) @IsString() @IsNotEmpty({ message: 'Le nom est requis' }) @MaxLength(50)
    lastName?: string;

    @IsOptional() @Transform(trim) @IsString() @MaxLength(30)
    phone?: string;

    @IsOptional() @Transform(trim) @IsString() @MaxLength(2000)
    adminNotes?: string;
}

export class UpdateRoleDto {
    @IsEnum(UserRole, { message: 'Rôle inconnu' })
    role: UserRole;
}

export class UpdateStatusDto {
    @IsBoolean()
    isActive: boolean;

    @IsOptional() @Transform(trim) @IsString() @MaxLength(300)
    reason?: string;
}
