import {
    IsEmail,
    IsString,
    MinLength,
    MaxLength,
    IsNotEmpty,
    IsOptional,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterDto {
    @ApiProperty({ example: 'john.doe@example.com' })
    @IsEmail()
    email: string;

    @ApiProperty({ example: 'SecurePass123!', minLength: 8 })
    @IsString()
    @MinLength(8)
    @MaxLength(64)
    password: string;

    @ApiProperty({ example: 'John' })
    @IsString()
    @MaxLength(50)
    firstName: string;

    @ApiProperty({ example: 'Doe' })
    @IsString()
    @MaxLength(50)
    lastName: string;

    @ApiProperty({ example: '+33612345678' })
    @IsString()
    @IsNotEmpty()
    phone: string;

    @ApiProperty({ example: 'MARIE-7K2P', required: false })
    @IsOptional()
    @IsString()
    @MaxLength(30)
    referralCode?: string;
}

export class LoginDto {
    @ApiProperty({ example: 'john.doe@example.com' })
    @IsEmail()
    email: string;

    @ApiProperty({ example: 'SecurePass123!' })
    @IsString()
    @MinLength(1)
    password: string;
}

export class RefreshDto {
    @ApiProperty()
    @IsString()
    refreshToken: string;
}

export class ForgotPasswordDto {
    @ApiProperty({ example: 'john.doe@example.com' })
    @IsEmail()
    @IsNotEmpty()
    email: string;
}

export class ResetPasswordDto {
    @ApiProperty({ example: 'SecurePass123!', minLength: 8 })
    @IsString()
    @MinLength(8)
    @MaxLength(64)
    @IsNotEmpty()
    password: string;

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    token: string;
}

export class ChangePasswordDto {
    @ApiProperty()
    @IsString({ message: 'Le mot de passe actuel est requis' })
    @IsNotEmpty({ message: 'Le mot de passe actuel est requis' })
    currentPassword: string;

    @ApiProperty({ minLength: 10, maxLength: 64 })
    @IsString({ message: 'Le nouveau mot de passe est requis' })
    @MinLength(10, { message: 'Le nouveau mot de passe doit contenir au moins 10 caractères' })
    @MaxLength(64, { message: 'Le nouveau mot de passe ne doit pas dépasser 64 caractères' })
    newPassword: string;
}
