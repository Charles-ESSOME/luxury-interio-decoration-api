import { Injectable, BadRequestException, ConflictException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Booking, BookingDocument, BookingStatus } from './schemas/booking.schema';
import { Service, ServiceDocument } from '../services-coiffure/schemas/service.schema';
import { CreateBookingDto } from './dto/create-booking.dto';
import { MailsService } from '../mails/mails.service';

@Injectable()
export class BookingsService {
    constructor(
        @InjectModel(Booking.name) private bookingModel: Model<BookingDocument>,
        @InjectModel(Service.name) private serviceModel: Model<ServiceDocument>,
        private readonly mailsService: MailsService,
    ) { }

    //Configuration des heures d'ouverture (extensible)
    private readonly openingTime = '09:00';
    private readonly closingTime = '19:00';
    private readonly intervalMin = 30; // créneaux de 30 min par défaut

    async getAvailableSlots(date: string, serviceId: string) {
        const service = await this.serviceModel.findById(serviceId);
        if (!service) throw new BadRequestException('Service non trouvé');

        const duration = service.durationMin;
        const bookings = await this.bookingModel.find({
            slotDate: date,
            status: { $in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] }
        });

        const slots = [];
        let currentTime = this.timeToMinutes(this.openingTime);
        const endDay = this.timeToMinutes(this.closingTime);

        while (currentTime + duration <= endDay) {
            const timeStr = this.minutesToTime(currentTime);
            const isAvailable = this.checkSlotAvailability(currentTime, duration, bookings);

            if (isAvailable) {
                slots.push(timeStr);
            }
            currentTime += this.intervalMin;
        }

        return slots;
    }

    async create(createBookingDto: CreateBookingDto, userId?: string) {
        const service = await this.serviceModel.findById(createBookingDto.serviceId);
        if (!service) throw new BadRequestException('Service non trouvé');

        // Vérifier si le créneau est toujours libre
        const existingBookings = await this.bookingModel.find({
            slotDate: createBookingDto.slotDate,
            status: { $in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] }
        });

        const startMin = this.timeToMinutes(createBookingDto.slotTime);
        const isFree = this.checkSlotAvailability(startMin, service.durationMin, existingBookings);

        if (!isFree) {
            throw new ConflictException('Ce créneau n\'est plus disponible');
        }

        const newBooking = new this.bookingModel({
            ...createBookingDto,
            userId: userId ? new Types.ObjectId(userId) : undefined,
            serviceId: new Types.ObjectId(createBookingDto.serviceId),
            durationMin: service.durationMin,
            status: BookingStatus.PENDING
        });

        const savedBooking = await newBooking.save();

        if (createBookingDto.clientEmail) {
            this.mailsService.sendBookingConfirmation(
                createBookingDto.clientEmail,
                createBookingDto.clientName,
                service.name,
                createBookingDto.slotDate,
                createBookingDto.slotTime
            );
        }

        return savedBooking;
    }

    async findAll(filters: { date?: string; status?: string } = {}) {
        const query: any = {};
        if (filters.date) query.slotDate = filters.date;
        if (filters.status) query.status = filters.status;

        return this.bookingModel
            .find(query)
            .populate('serviceId', 'name durationMin price')
            .sort({ slotDate: 1, slotTime: 1 })
            .exec();
    }

    async findMyBookings(userId: string) {
        return this.bookingModel
            .find({ userId: new Types.ObjectId(userId) })
            .populate('serviceId', 'name durationMin price iconPath')
            .sort({ slotDate: -1, slotTime: -1 }) // Trier du plus récent au plus ancien
            .exec();
    }

    async updateStatus(id: string, status: BookingStatus) {
        const booking = await this.bookingModel
            .findByIdAndUpdate(id, { status }, { new: true })
            .exec();
        if (!booking) throw new BadRequestException('Réservation non trouvée');
        return booking;
    }

    private checkSlotAvailability(startMin: number, duration: number, bookings: BookingDocument[]) {
        const endMin = startMin + duration;

        for (const booking of bookings) {
            const bookingStart = this.timeToMinutes(booking.slotTime);
            const bookingEnd = bookingStart + booking.durationMin;

            // Chevauchement si (start < bookingEnd) ET (end > bookingStart)
            if (startMin < bookingEnd && endMin > bookingStart) {
                return false;
            }
        }
        return true;
    }

    private timeToMinutes(time: string): number {
        const [hours, minutes] = time.split(':').map(Number);
        return hours * 60 + minutes;
    }

    private minutesToTime(minutes: number): string {
        const h = Math.floor(minutes / 60);
        const m = minutes % 60;
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    }
}
