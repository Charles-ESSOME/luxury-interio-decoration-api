import { Body, Controller, Get, Header, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Permission } from '../common/permissions';
import { ReferralsService } from './referrals.service';
import {
    AdjustCreditDto,
    CancelReferralDto,
    ListReferralsQueryDto,
    PagedReferralsQueryDto,
    PaginationQueryDto,
    UpdateReferralSettingsDto,
    ValidateReferralCodeDto,
} from './dto/referral.dto';

@ApiTags('referrals')
@Controller('referrals')
export class ReferralsController {
    constructor(private readonly referralsService: ReferralsService) { }

    // ── Public ─────────────────────────────────────────────────────────────────
    @Get('settings')
    @ApiOperation({ summary: 'Réglages publics du parrainage' })
    publicSettings() {
        return this.referralsService.getPublicSettings();
    }

    @Post('validate')
    @UseGuards(OptionalJwtAuthGuard)
    @ApiOperation({ summary: 'Vérifier un code de parrainage' })
    validate(@Body() dto: ValidateReferralCodeDto, @Req() req: any) {
        return this.referralsService.checkCode(dto.code, { userId: req.user?._id?.toString(), email: req.user?.email });
    }

    // ── Client connecté ────────────────────────────────────────────────────────
    @Get('me')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: 'Mon espace parrainage (code, filleuls, avoir)' })
    me(@CurrentUser() user: any) {
        return this.referralsService.getMyReferralSpace(user._id.toString());
    }

    // ── Admin ──────────────────────────────────────────────────────────────────
    @Get('admin/stats')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.REFERRALS_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Indicateurs du parrainage' })
    stats() {
        return this.referralsService.adminStats();
    }

    @Get('admin/settings')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.REFERRALS_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Réglages du parrainage' })
    getSettings() {
        return this.referralsService.getSettings();
    }

    @Put('admin/settings')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.REFERRALS_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Modifier les réglages du parrainage' })
    updateSettings(@Body() dto: UpdateReferralSettingsDto) {
        return this.referralsService.updateSettings(dto);
    }

    @Get('admin/export')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.REFERRALS_MANAGE)
    @ApiBearerAuth('access-token')
    @Header('Content-Type', 'text/csv; charset=utf-8')
    @Header('Content-Disposition', 'attachment; filename="parrainages.csv"')
    @ApiOperation({ summary: '[Admin] Export CSV des parrainages' })
    exportCsv(@Query() query: ListReferralsQueryDto) {
        return this.referralsService.adminExportCsv(query);
    }

    @Get('admin')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.REFERRALS_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Liste des parrainages' })
    list(@Query() query: PagedReferralsQueryDto) {
        return this.referralsService.adminList(query, query.page, query.limit);
    }

    @Get('admin/links')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.REFERRALS_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Clients rattachés à un parrain, avec ou sans commande' })
    links(@Query() query: PaginationQueryDto) {
        return this.referralsService.adminLinks(query.page, query.limit);
    }

    @Get('admin/referrers/:userId')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.REFERRALS_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Fiche d\'un parrain' })
    referrer(@Param('userId') userId: string) {
        return this.referralsService.adminReferrerDetail(userId);
    }

    @Patch('admin/referrers/:userId/credit')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.REFERRALS_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Ajuster le solde d\'avoir d\'un client' })
    adjustCredit(@Param('userId') userId: string, @Body() dto: AdjustCreditDto, @CurrentUser() admin: any) {
        return this.referralsService.adminAdjustCredit(userId, dto.amount, dto.reason, admin._id.toString());
    }

    @Patch('admin/referrers/:userId/toggle-code')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.REFERRALS_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Activer ou désactiver le code d\'un parrain' })
    toggleCode(@Param('userId') userId: string, @Body('active') active: boolean) {
        return this.referralsService.adminSetCodeActive(userId, !!active);
    }

    @Patch('admin/:id/cancel')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.REFERRALS_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Annuler un parrainage' })
    cancel(@Param('id') id: string, @Body() dto: CancelReferralDto, @CurrentUser() admin: any) {
        return this.referralsService.adminCancel(id, dto.reason, admin._id.toString());
    }
}
