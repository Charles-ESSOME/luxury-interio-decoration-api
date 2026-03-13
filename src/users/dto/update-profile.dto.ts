import { IsString, IsOptional, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateProfileDto {
    @ApiPropertyOptional({ example: 'John' })
    @IsString()
    @IsOptional()
    @MaxLength(50)
    firstName?: string;

    @ApiPropertyOptional({ example: 'Doe' })
    @IsString()
    @IsOptional()
    @MaxLength(50)
    lastName?: string;

    @ApiPropertyOptional({ example: '+33612345678' })
    @IsString()
    @IsOptional()
    phone?: string;

    @ApiPropertyOptional({ example: 'https://example.com/avatar.jpg' })
    @IsString()
    @IsOptional()
    avatar?: string;

    @ApiPropertyOptional()
    @IsOptional()
    addresses?: Array<{
        label: string;
        street: string;
        city: string;
        country: string;
        zip: string;
        isDefault: boolean;
    }>;
}
