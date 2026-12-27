import {
    Controller, Get, Post, Patch, Delete, Body, Param, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { CategoriesService, CreateCategoryDto } from './categories.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/permissions.decorator';
import { Permission } from '../common/permissions';

@ApiTags('Categories')
@Controller('categories')
export class CategoriesController {
    constructor(private readonly categoriesService: CategoriesService) { }

    @Get()
    @ApiOperation({ summary: 'Liste des catégories' })
    findAll() {
        return this.categoriesService.findAll(false); // Admin context / Mixed context
    }

    @Get(':id')
    @ApiOperation({ summary: 'Détail d\'une catégorie' })
    findOne(@Param('id') id: string) {
        return this.categoriesService.findOne(id);
    }

    @Post()
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.CATALOG_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Créer une catégorie' })
    create(@Body() dto: CreateCategoryDto) {
        return this.categoriesService.create(dto);
    }

    @Patch(':id')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.CATALOG_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Modifier une catégorie' })
    update(@Param('id') id: string, @Body() dto: Partial<CreateCategoryDto>) {
        return this.categoriesService.update(id, dto);
    }

    @Delete(':id')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.CATALOG_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Supprimer une catégorie' })
    remove(@Param('id') id: string) {
        return this.categoriesService.remove(id);
    }
}
