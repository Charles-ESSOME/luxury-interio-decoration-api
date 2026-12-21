import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../users/schemas/user.schema';
import { CouponsService, CreateCouponDto } from './coupons.service';

@ApiTags('coupons')
@Controller('coupons')
export class CouponsController {
    constructor(private readonly couponsService: CouponsService) { }

    @Get()
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({ summary: '[Admin] Liste des coupons' })
    findAll() {
        return this.couponsService.findAll();
    }

    @Post('validate')
    @ApiOperation({ summary: 'Valider un code promo' })
    validate(@Body('code') code: string, @Body('orderTotal') orderTotal: number) {
        return this.couponsService.validateCode(code, orderTotal);
    }

    @Post()
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({ summary: '[Admin] Créer un coupon' })
    create(@Body() dto: CreateCouponDto) {
        return this.couponsService.create(dto);
    }

    @Patch(':id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({ summary: '[Admin] Modifier un coupon' })
    update(@Param('id') id: string, @Body() dto: Partial<CreateCouponDto>) {
        return this.couponsService.update(id, dto);
    }

    @Patch(':id/toggle-active')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({ summary: '[Admin] Activer/désactiver un coupon' })
    toggleActive(@Param('id') id: string) {
        return this.couponsService.toggleActive(id);
    }

    @Delete(':id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({ summary: '[Admin] Supprimer un coupon' })
    remove(@Param('id') id: string) {
        return this.couponsService.remove(id);
    }
}
