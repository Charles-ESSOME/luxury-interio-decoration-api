import {
    Controller, Get, Post, Patch, Body, Param, Query, UseGuards, Req
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { OrdersService, CreateOrderDto } from './orders.service';
import { OrderStatus } from './schemas/order.schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { hasPermission, Permission } from '../common/permissions';

@ApiTags('Orders')
@Controller('orders')
export class OrdersController {
    constructor(
        private readonly ordersService: OrdersService,
        private readonly jwtService: JwtService
    ) { }

    @Post()
    @ApiOperation({ summary: 'Créer une commande' })
    create(@Body() dto: CreateOrderDto, @Req() req: any) {
        // Never trust a userId coming from the body: only the verified token can set it.
        dto.userId = undefined;
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.split(' ')[1]) {
            try {
                const token = authHeader.split(' ')[1];
                // Prefer signature verification when secret is available.
                const decoded = process.env.JWT_ACCESS_SECRET
                    ? (this.jwtService.verify(token, { secret: process.env.JWT_ACCESS_SECRET }) as any)
                    : (this.jwtService.decode(token) as any);
                if (decoded && decoded.sub) {
                    dto.userId = decoded.sub;
                }
            } catch (err) { }
        }
        return this.ordersService.create(dto);
    }

    @Get('me')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: 'Mes commandes (client connecté)' })
    getMyOrders(@CurrentUser() user: any) {
        return this.ordersService.findMyOrders(user._id.toString());
    }

    @Get(':id')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: 'Détail d\'une commande' })
    findOne(@Param('id') id: string, @CurrentUser() user: any) {
        return this.ordersService.findOne(id, user._id.toString(), hasPermission(user, Permission.ORDERS_MANAGE));
    }

    // ── Routes Admin ─────────────────────────────────────────────────────
    @Get()
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.ORDERS_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Liste toutes les commandes' })
    findAll(
        @Query('status') status?: string,
        @Query('page') page?: number,
        @Query('limit') limit?: number,
    ) {
        return this.ordersService.findAll({ status, page, limit });
    }

    @Patch(':id/status')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.ORDERS_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Mettre à jour le statut d\'une commande' })
    updateStatus(
        @Param('id') id: string,
        @Body('status') status: OrderStatus,
    ) {
        return this.ordersService.updateStatus(id, status);
    }

    @Patch(':id/tracking')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.ORDERS_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Ajouter un numéro de suivi' })
    addTracking(
        @Param('id') id: string,
        @Body('trackingNumber') trackingNumber: string,
    ) {
        return this.ordersService.addTracking(id, trackingNumber);
    }

    @Get('admin/stats')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.ORDERS_MANAGE)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: '[Admin] Statistiques du dashboard' })
    getStats() {
        return this.ordersService.getDashboardStats();
    }
}
