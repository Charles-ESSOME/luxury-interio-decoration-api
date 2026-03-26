import { Injectable, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Booking, BookingDocument, BookingStatus, PaymentStatus, PaymentType } from './schemas/booking.schema';
import { Service, ServiceDocument } from '../services-coiffure/schemas/service.schema';
import { CreateBookingDto } from './dto/create-booking.dto';
import { MailsService } from '../mails/mails.service';
import { FlutterwaveService } from '../payments/flutterwave.service';

@Injectable()
export class BookingsService {
    constructor(
        @InjectModel(Booking.name) private bookingModel: Model<BookingDocument>,
        @InjectModel(Service.name) private serviceModel: Model<ServiceDocument>,
        private readonly mailsService: MailsService,
        private readonly flutterwaveService: FlutterwaveService,
    ) { }

    // Configuration des heures d'ouverture
    private readonly openingTime = '09:00';
    private readonly closingTime = '19:00';
    private readonly intervalMin = 30;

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

        // Calculer le montant à payer
        const servicePrice = service.price;
        const paymentType = createBookingDto.paymentType as PaymentType;
        const amountToPay = paymentType === PaymentType.DEPOSIT
            ? Math.ceil(servicePrice * 0.25)
            : servicePrice;

        const newBooking = new this.bookingModel({
            ...createBookingDto,
            userId: userId ? new Types.ObjectId(userId) : undefined,
            serviceId: new Types.ObjectId(createBookingDto.serviceId),
            durationMin: service.durationMin,
            status: BookingStatus.PENDING,
            paymentType,
            servicePrice,
            amountPaid: 0,
            paymentStatus: PaymentStatus.PENDING,
        });

        const savedBooking = await newBooking.save();
        return {
            booking: savedBooking,
            amountToPay,
            servicePrice,
            paymentType,
        };
    }

    /**
     * Confirm payment for a booking after Flutterwave transaction.
     */
    async confirmPayment(bookingId: string, transactionId: string) {
        const booking = await this.bookingModel.findById(bookingId).populate('serviceId', 'name price');
        if (!booking) throw new NotFoundException('Réservation non trouvée');

        if (booking.paymentStatus === PaymentStatus.PAID) {
            return { message: 'Paiement déjà confirmé', booking };
        }

        // Verify with Flutterwave
        const verification = await this.flutterwaveService.verifyTransaction(transactionId);

        if (verification.status === 'successful') {
            booking.paymentStatus = PaymentStatus.PAID;
            booking.paymentTransactionId = transactionId;
            booking.paymentTxRef = verification.txRef;
            booking.amountPaid = verification.amount;
            booking.status = BookingStatus.CONFIRMED;
            await booking.save();

            // Calculate remaining amount
            const remainingAmount = booking.servicePrice > booking.amountPaid 
                ? booking.servicePrice - booking.amountPaid 
                : 0;

            // Send confirmation email
            if (booking.clientEmail) {
                this.mailsService.sendBookingPaymentConfirmed(
                    booking.clientEmail,
                    booking.clientName,
                    (booking.serviceId as any)?.name || 'Service',
                    booking.slotDate,
                    booking.slotTime,
                    booking.amountPaid,
                    remainingAmount,
                    booking.paymentType === PaymentType.DEPOSIT,
                    booking.paymentTxRef || transactionId,
                );
            }

            return { status: 'success', verification, booking };
        } else {
            booking.paymentStatus = PaymentStatus.FAILED;
            await booking.save();
            return { status: 'failed', verification, booking };
        }
    }

    /**
     * Reschedule a booking to a new date/time if the slot is available.
     */
    async reschedule(bookingId: string, newDate: string, newTime: string, userId?: string) {
        const booking = await this.bookingModel.findById(bookingId);
        if (!booking) throw new NotFoundException('Réservation non trouvée');

        // Only the owner or admin can reschedule
        if (userId && booking.userId && booking.userId.toString() !== userId) {
            throw new BadRequestException('Vous ne pouvez pas modifier cette réservation');
        }

        // Cannot reschedule cancelled/completed bookings
        if ([BookingStatus.CANCELLED, BookingStatus.COMPLETED].includes(booking.status)) {
            throw new BadRequestException('Impossible de modifier une réservation annulée ou terminée');
        }

        // Check if the new slot is available
        const existingBookings = await this.bookingModel.find({
            slotDate: newDate,
            status: { $in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
            _id: { $ne: booking._id }, // Exclude this booking
        });

        const startMin = this.timeToMinutes(newTime);
        const isFree = this.checkSlotAvailability(startMin, booking.durationMin, existingBookings);

        if (!isFree) {
            throw new ConflictException('Ce nouveau créneau n\'est plus disponible');
        }

        const oldDate = booking.slotDate;
        const oldTime = booking.slotTime;

        booking.slotDate = newDate;
        booking.slotTime = newTime;
        const savedBooking = await booking.save();

        if (savedBooking.clientEmail) {
            this.mailsService.sendBookingRescheduled(
                savedBooking.clientEmail,
                savedBooking.clientName,
                (savedBooking.serviceId as any)?.name || 'Service',
                oldDate,
                oldTime,
                newDate,
                newTime,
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
            .sort({ slotDate: -1, slotTime: -1 })
            .exec();
    }

    async updateStatus(id: string, status: BookingStatus) {
        const booking = await this.bookingModel
            .findByIdAndUpdate(id, { status }, { new: true })
            .populate('serviceId', 'name')
            .exec();
        if (!booking) throw new BadRequestException('Réservation non trouvée');

        // Send cancellation email if cancelled
        if (status === BookingStatus.CANCELLED && booking.clientEmail) {
            this.mailsService.sendBookingCancelled(
                booking.clientEmail,
                booking.clientName,
                (booking.serviceId as any)?.name || 'Service',
                booking.slotDate,
                booking.slotTime,
            );
        }

        return booking;
    }

    async requestCancel(id: string, reason: string, userId?: string) {
        const booking = await this.bookingModel.findById(id).populate('serviceId', 'name');
        if (!booking) throw new NotFoundException('Réservation non trouvée');

        // Check if user is owner
        if (userId && booking.userId && booking.userId.toString() !== userId.toString()) {
            throw new BadRequestException('Vous ne pouvez pas annuler cette réservation');
        }

        // Only confirmed bookings can be cancelled
        if (booking.status !== BookingStatus.CONFIRMED) {
            throw new BadRequestException('Seule une réservation confirmée peut être annulée');
        }

        // New rule: check 24h limit
        const now = new Date();
        const bookingDate = new Date(`${booking.slotDate}T${booking.slotTime}`);
        const diffInMs = bookingDate.getTime() - now.getTime();
        const diffInHours = diffInMs / (1000 * 60 * 60);

        if (diffInHours < 24) {
            throw new BadRequestException('Les annulations doivent être demandées au moins 24h à l\'avance');
        }

        booking.status = BookingStatus.CANCEL_REQUESTED;
        booking.cancelReason = reason;
        await booking.save();

        // Notify Admins
        this.mailsService.sendAdminCancelRequest(booking, reason);

        // Notify Client that request is received
        if (booking.clientEmail) {
            this.mailsService.sendCancelRequestReceived(
                booking.clientEmail,
                booking.clientName,
                (booking.serviceId as any)?.name || 'Service',
                booking.slotDate,
                booking.slotTime
            );
        }

        return booking;
    }

    private checkSlotAvailability(startMin: number, duration: number, bookings: BookingDocument[]) {
        const endMin = startMin + duration;

        for (const booking of bookings) {
            const bookingStart = this.timeToMinutes(booking.slotTime);
            const bookingEnd = bookingStart + booking.durationMin;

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
