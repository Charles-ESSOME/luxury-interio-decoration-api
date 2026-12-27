import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ServicesCoiffureService } from './services-coiffure.service';
import { Service } from './schemas/service.schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/permissions.decorator';
import { Permission } from '../common/permissions';

@ApiTags('Services')
@Controller('services')
export class ServicesCoiffureController {
    constructor(private readonly servicesCoiffureService: ServicesCoiffureService) { }

    @Get()
    @ApiOperation({ summary: 'Liste de tous les services de coiffure actifs' })
    findAll() {
        return this.servicesCoiffureService.findAll();
    }

    @Get(':id')
    @ApiOperation({ summary: 'Détail d\'un service par ID' })
    findOne(@Param('id') id: string) {
        return this.servicesCoiffureService.findById(id);
    }

    @Post()
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.CATALOG_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Créer un service' })
    create(@Body() dto: Partial<Service>) {
        return this.servicesCoiffureService.create(dto);
    }

    @Patch(':id')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.CATALOG_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Modifier un service' })
    update(@Param('id') id: string, @Body() dto: Partial<Service>) {
        return this.servicesCoiffureService.update(id, dto);
    }

    @Delete(':id')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.CATALOG_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Supprimer un service' })
    remove(@Param('id') id: string) {
        return this.servicesCoiffureService.remove(id);
    }
}
