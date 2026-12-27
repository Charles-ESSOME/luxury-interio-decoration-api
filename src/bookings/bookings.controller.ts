import { Controller, Get, Post, Patch, Body, Query, UseGuards, Param, Req } from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { ApiTags, ApiOperation, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { BookingStatus } from './schemas/booking.schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/permissions.decorator';
import { Permission } from '../common/permissions';

@ApiTags('bookings')
@Controller('bookings')
export class BookingsController {
    constructor(private readonly bookingsService: BookingsService) { }

    @Get()
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.BOOKINGS_MANAGE)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Liste toutes les réservations (Admin)' })
    async findAll(
        @Query('date') date?: string,
        @Query('status') status?: string,
    ) {
        return this.bookingsService.findAll({ date, status });
    }

    @Get('me')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Récupère les réservations de l\'utilisateur connecté' })
    async findMyBookings(@Req() req: any) {
        return this.bookingsService.findMyBookings(req.user._id);
    }

    @Patch(':id/status')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.BOOKINGS_MANAGE)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Mettre à jour le statut d\'une réservation' })
    async updateStatus(
        @Param('id') id: string,
        @Body('status') status: BookingStatus,
    ) {
        return this.bookingsService.updateStatus(id, status);
    }

    @Get('available-slots')
    @ApiOperation({ summary: 'Get available time slots for a service on a given date' })
    @ApiQuery({ name: 'date', description: 'YYYY-MM-DD' })
    @ApiQuery({ name: 'serviceId', description: 'ID of the service' })
    async getSlots(
        @Query('date') date: string,
        @Query('serviceId') serviceId: string
    ) {
        return this.bookingsService.getAvailableSlots(date, serviceId);
    }

    @Post()
    @UseGuards(OptionalJwtAuthGuard)
    @ApiOperation({ summary: 'Create a new booking (returns amount to pay)' })
    async create(@Body() createBookingDto: CreateBookingDto, @Req() req: any) {
        const userId = req.user ? req.user._id : undefined;
        return this.bookingsService.create(createBookingDto, userId);
    }

    @Post(':id/confirm-payment')
    @ApiOperation({ summary: 'Confirm Flutterwave payment for a booking' })
    async confirmPayment(
        @Param('id') id: string,
        @Body() data: { transactionId: string },
    ) {
        return this.bookingsService.confirmPayment(id, data.transactionId);
    }

    @Patch(':id/reschedule')
    @UseGuards(OptionalJwtAuthGuard)
    @ApiOperation({ summary: 'Reschedule a booking to a new date/time' })
    async reschedule(
        @Param('id') id: string,
        @Body() data: { slotDate: string; slotTime: string },
        @Req() req: any,
    ) {
        const userId = req.user ? req.user._id : undefined;
        return this.bookingsService.reschedule(id, data.slotDate, data.slotTime, userId);
    }

    @Patch(':id/request-cancel')
    @UseGuards(OptionalJwtAuthGuard)
    @ApiOperation({ summary: 'Request a booking cancellation' })
    async requestCancel(
        @Param('id') id: string,
        @Body() data: { reason: string },
        @Req() req: any,
    ) {
        const userId = req.user ? req.user._id : undefined;
        return this.bookingsService.requestCancel(id, data.reason, userId);
    }
}
