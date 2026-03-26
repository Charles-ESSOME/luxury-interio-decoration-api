import { IsString, IsEmail, IsNotEmpty, IsOptional, IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateBookingDto {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    serviceId: string;

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    slotDate: string; // YYYY-MM-DD

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    slotTime: string; // HH:MM

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    clientName: string;

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    clientPhone: string;

    @ApiProperty()
    @IsEmail()
    @IsOptional()
    clientEmail?: string;

    @ApiProperty()
    @IsString()
    @IsOptional()
    notes?: string;

    @ApiProperty({ enum: ['deposit', 'full'], description: 'deposit = 25%, full = 100%' })
    @IsEnum(['deposit', 'full'])
    @IsNotEmpty()
    paymentType: 'deposit' | 'full';
}
