import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    Query,
    UseGuards,
} from '@nestjs/common';
import {
    ApiTags,
    ApiOperation,
    ApiBearerAuth,
    ApiParam,
} from '@nestjs/swagger';
import { ProductsService } from './products.service';
import {
    CreateProductDto,
    UpdateProductDto,
    QueryProductDto,
} from './dto/product.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/permissions.decorator';
import { Permission } from '../common/permissions';

@ApiTags('Products')
@Controller('products')
export class ProductsController {
    constructor(private productsService: ProductsService) { }

    @Get()
    @ApiOperation({ summary: 'Liste paginée des produits avec filtres' })
    findAll(@Query() query: QueryProductDto) {
        return this.productsService.findAll(query);
    }

    @Get('featured')
    @ApiOperation({ summary: 'Produits mis en avant (homepage)' })
    getFeatured() {
        return this.productsService.getFeatured();
    }

    @Get(':slug')
    @ApiParam({ name: 'slug', description: 'Slug du produit' })
    @ApiOperation({ summary: 'Fiche produit par slug' })
    findOne(@Param('slug') slug: string) {
        return this.productsService.findBySlug(slug);
    }

    @Post()
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.CATALOG_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Créer un produit' })
    create(@Body() dto: CreateProductDto) {
        return this.productsService.create(dto);
    }

    @Patch(':id')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.CATALOG_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Modifier un produit' })
    update(@Param('id') id: string, @Body() dto: UpdateProductDto) {
        return this.productsService.update(id, dto);
    }

    @Delete(':id')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.CATALOG_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Supprimer un produit' })
    remove(@Param('id') id: string) {
        return this.productsService.remove(id);
    }
}
