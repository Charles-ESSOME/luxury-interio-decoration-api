import {
    IsEmail,
    IsString,
    MinLength,
    MaxLength,
    IsOptional,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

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

    @ApiPropertyOptional({ example: '+33612345678' })
    @IsString()
    @IsOptional()
    phone?: string;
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
