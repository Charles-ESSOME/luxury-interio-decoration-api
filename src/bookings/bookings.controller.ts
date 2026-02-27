import { Controller, Get, Post, Patch, Body, Query, UseGuards, Param } from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { BookingStatus } from './schemas/booking.schema';
// import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
// import { RolesGuard } from '../common/guards/roles.guard';
// import { Roles } from '../common/decorators/roles.decorator';
// import { UserRole } from '../users/schemas/user.schema';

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
    @ApiOperation({ summary: 'Create a new booking' })
    async create(@Body() createBookingDto: CreateBookingDto) {
        // En Phase 3 on permet la création sans auth (clientName/Phone obligatoires)
        return this.bookingsService.create(createBookingDto);
    }
}
