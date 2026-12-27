import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ReviewsService } from './reviews.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Permission } from '../common/permissions';

@ApiTags('Reviews')
@Controller('reviews')
export class ReviewsController {
    constructor(private readonly reviewsService: ReviewsService) { }

    @Get('product/:productId')
    @ApiOperation({ summary: 'Avis approuvés pour un produit' })
    findByProduct(
        @Param('productId') productId: string,
        @Query('page') page = 1,
        @Query('limit') limit = 10,
    ) {
        return this.reviewsService.findByProduct(productId, +page, +limit);
    }

    @Post()
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: 'Laisser un avis (client connecté)' })
    create(
        @CurrentUser() user: any,
        @Body() dto: { productId: string; rating: number; comment: string },
    ) {
        return this.reviewsService.create(user._id.toString(), dto);
    }

    // ── Admin ──────────────────────────────────────────────────────────────
    @Get()
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.CONTENT_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Liste paginée de tous les avis' })
    findAll(
        @Query('page') page = 1,
        @Query('limit') limit = 20,
        @Query('approved') approved?: string,
    ) {
        const isApproved = approved === 'true' ? true : approved === 'false' ? false : undefined;
        return this.reviewsService.findAll(+page, +limit, isApproved);
    }

    @Patch(':id/approve')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.CONTENT_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Approuver un avis' })
    approve(@Param('id') id: string) {
        return this.reviewsService.approve(id);
    }

    @Delete(':id')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.CONTENT_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Supprimer un avis' })
    remove(@Param('id') id: string) {
        return this.reviewsService.remove(id);
    }
}
