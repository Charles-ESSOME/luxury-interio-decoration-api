import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Coupon, CouponDocument, CouponType } from './schemas/coupon.schema';

export class CreateCouponDto {
    code: string;
    type: CouponType;
    value: number;
    minOrder?: number;
    maxUses?: number;
    expiresAt?: Date;
}

@Injectable()
export class CouponsService {
    constructor(
        @InjectModel(Coupon.name) private couponModel: Model<CouponDocument>
    ) { }

    async findAll() {
        return this.couponModel.find().sort({ createdAt: -1 }).exec();
    }

    async findOne(id: string): Promise<CouponDocument> {
        const coupon = await this.couponModel.findById(id).exec();
        if (!coupon) throw new NotFoundException('Coupon non trouvé');
        return coupon;
    }

    async validateCode(code: string, orderTotal: number): Promise<{ discount: number; couponId: string }> {
        const coupon = await this.couponModel.findOne({
            code: code.toUpperCase(),
            isActive: true,
        }).exec();

        if (!coupon) throw new NotFoundException('Code promo invalide ou expiré');
        if (coupon.expiresAt && new Date() > coupon.expiresAt)
            throw new BadRequestException('Ce code promo est expiré');
        if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses)
            throw new BadRequestException('Ce code promo a atteint son nombre maximum d\'utilisations');
        if (orderTotal < coupon.minOrder)
            throw new BadRequestException(`Commande minimale de ${coupon.minOrder}€ requise`);

        const discount = coupon.type === CouponType.PERCENT
            ? (orderTotal * coupon.value) / 100
            : coupon.value;

        return { discount: Math.min(discount, orderTotal), couponId: coupon._id.toString() };
    }

    async create(dto: CreateCouponDto): Promise<CouponDocument> {
        return this.couponModel.create({ ...dto, code: dto.code.toUpperCase() });
    }

    async update(id: string, dto: Partial<CreateCouponDto>): Promise<CouponDocument> {
        const coupon = await this.couponModel
            .findByIdAndUpdate(id, dto, { new: true })
            .exec();
        if (!coupon) throw new NotFoundException('Coupon non trouvé');
        return coupon;
    }

    async toggleActive(id: string): Promise<CouponDocument> {
        const coupon = await this.findOne(id);
        return this.couponModel
            .findByIdAndUpdate(id, { isActive: !coupon.isActive }, { new: true })
            .exec() as Promise<CouponDocument>;
    }

    async remove(id: string): Promise<void> {
        await this.couponModel.findByIdAndDelete(id).exec();
    }

    async incrementUsage(id: string): Promise<void> {
        await this.couponModel.findByIdAndUpdate(id, { $inc: { usedCount: 1 } }).exec();
    }
}
