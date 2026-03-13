import { Controller, Get, Post, Patch, Body, Query, UseGuards, Param, Req } from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { ApiTags, ApiOperation, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { BookingStatus } from './schemas/booking.schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';

@ApiTags('bookings')
@Controller('bookings')
export class BookingsController {
    constructor(private readonly bookingsService: BookingsService) { }

    @Get()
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
    @ApiOperation({ summary: 'Create a new booking' })
    async create(@Body() createBookingDto: CreateBookingDto, @Req() req: any) {
        // En Phase 6 on permet la création sans auth, mais on lie l'ID si connecté
        const userId = req.user ? req.user._id : undefined;
        return this.bookingsService.create(createBookingDto, userId);
    }
}
