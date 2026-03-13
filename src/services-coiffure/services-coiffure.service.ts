import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Service, ServiceDocument } from './schemas/service.schema';

@Injectable()
export class ServicesCoiffureService {
    constructor(
        @InjectModel(Service.name) private serviceModel: Model<ServiceDocument>,
    ) { }

    async findAll() {
        return this.serviceModel.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).exec();
    }

    async findById(id: string): Promise<ServiceDocument> {
        const service = await this.serviceModel.findById(id).exec();
        if (!service) throw new NotFoundException('Service non trouvé');
        return service;
    }

    async create(dto: Partial<Service>): Promise<ServiceDocument> {
        return this.serviceModel.create(dto);
    }

    async update(id: string, dto: Partial<Service>): Promise<ServiceDocument> {
        const service = await this.serviceModel
            .findByIdAndUpdate(id, dto, { new: true })
            .exec();
        if (!service) throw new NotFoundException('Service non trouvé');
        return service;
    }

    async remove(id: string): Promise<void> {
        const result = await this.serviceModel.findByIdAndDelete(id).exec();
        if (!result) throw new NotFoundException('Service non trouvé');
    }
}
