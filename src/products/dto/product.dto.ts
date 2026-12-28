import {
    IsString,
    IsNumber,
    IsOptional,
    IsBoolean,
    IsArray,
    Min,
    IsMongoId,
    IsIn,
    ValidateNested,
    IsObject,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { OCCASIONS } from '../../common/occasions';

export class ProductVariantDto {
    @ApiProperty()
    @IsString()
    sku: string;

    @ApiPropertyOptional()
    @IsObject()
    @IsOptional()
    attributes?: Record<string, string>;

    @ApiProperty()
    @IsNumber()
    @Min(0)
    price: number;

    @ApiProperty()
    @IsNumber()
    @Min(0)
    stock: number;
}

export class ProductImageDto {
    @ApiProperty()
    @IsString()
    url: string;

    @ApiPropertyOptional()
    @IsString()
    @IsOptional()
    alt?: string;

    @ApiPropertyOptional()
    @IsBoolean()
    @IsOptional()
    isPrimary?: boolean;
}

export class CreateProductDto {
    @ApiProperty()
    @IsString()
    name: string;

    @ApiProperty()
    @IsString()
    slug: string;

    @ApiProperty()
    @IsString()
    description: string;

    @ApiProperty()
    @IsMongoId()
    categoryId: string;

    @ApiPropertyOptional()
    @IsNumber()
    @Min(0)
    @IsOptional()
    price?: number;

    @ApiPropertyOptional()
    @IsNumber()
    @Min(0)
    @IsOptional()
    stock?: number;

    @ApiPropertyOptional({ type: [ProductImageDto] })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => ProductImageDto)
    @IsOptional()
    images?: ProductImageDto[];

    @ApiPropertyOptional({ type: [ProductVariantDto] })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => ProductVariantDto)
    @IsOptional()
    variants?: ProductVariantDto[];

    @ApiPropertyOptional()
    @IsString()
    @IsOptional()
    seoTitle?: string;

    @ApiPropertyOptional()
    @IsString()
    @IsOptional()
    seoDescription?: string;

    @ApiPropertyOptional()
    @IsArray()
    @IsString({ each: true })
    @IsOptional()
    tags?: string[];

    @ApiPropertyOptional({ enum: OCCASIONS, isArray: true })
    @IsArray()
    @IsIn(OCCASIONS, { each: true })
    @IsOptional()
    occasions?: string[];

    @ApiPropertyOptional()
    @IsBoolean()
    @IsOptional()
    isPersonalizable?: boolean;

    @ApiPropertyOptional()
    @IsBoolean()
    @IsOptional()
    isFeatured?: boolean;

    @ApiPropertyOptional()
    @IsBoolean()
    @IsOptional()
    isActive?: boolean;
}

export class UpdateProductDto extends PartialType(CreateProductDto) { }

export class QueryProductDto {
    @ApiPropertyOptional()
    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    page?: number;

    @ApiPropertyOptional()
    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    limit?: number;

    @ApiPropertyOptional()
    @IsString()
    @IsOptional()
    category?: string;

    @ApiPropertyOptional({ enum: OCCASIONS })
    @IsIn(OCCASIONS)
    @IsOptional()
    occasion?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    minPrice?: number;

    @ApiPropertyOptional()
    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    maxPrice?: number;

    @ApiPropertyOptional()
    @IsString()
    @IsOptional()
    search?: string;

    @ApiPropertyOptional({ enum: ['price', 'createdAt', 'salesCount', 'averageRating'] })
    @IsString()
    @IsOptional()
    sort?: string;

    @ApiPropertyOptional({ enum: ['asc', 'desc'] })
    @IsString()
    @IsOptional()
    order?: 'asc' | 'desc';

    @ApiPropertyOptional()
    @IsOptional()
    @Transform(({ value }) => value === 'true')
    @IsBoolean()
    featured?: boolean;

    @ApiPropertyOptional({ enum: ['active', 'inactive', 'all'] })
    @IsString()
    @IsOptional()
    status?: string;
}
