import { Controller, Get, Post, Patch, Delete, Body, Param } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { CouponsService, CreateCouponDto } from './coupons.service';

@ApiTags('coupons')
@Controller('coupons')
export class CouponsController {
    constructor(private readonly couponsService: CouponsService) { }

    @Get()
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
    @ApiOperation({ summary: '[Admin] Créer un coupon' })
    create(@Body() dto: CreateCouponDto) {
        return this.couponsService.create(dto);
    }

    @Patch(':id')
    @ApiOperation({ summary: '[Admin] Modifier un coupon' })
    update(@Param('id') id: string, @Body() dto: Partial<CreateCouponDto>) {
        return this.couponsService.update(id, dto);
    }

    @Patch(':id/toggle-active')
    @ApiOperation({ summary: '[Admin] Activer/désactiver un coupon' })
    toggleActive(@Param('id') id: string) {
        return this.couponsService.toggleActive(id);
    }

    @Delete(':id')
    @ApiOperation({ summary: '[Admin] Supprimer un coupon' })
    remove(@Param('id') id: string) {
        return this.couponsService.remove(id);
    }
}
