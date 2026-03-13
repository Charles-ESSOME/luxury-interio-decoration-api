import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument, UserRole } from './schemas/user.schema';

@Injectable()
export class UsersService {
    constructor(
        @InjectModel(User.name) private userModel: Model<UserDocument>
    ) { }

    async findAll(page = 1, limit = 20, search?: string, role?: string, isActive?: boolean) {
        const query: any = {};
        
        if (search) {
            query.$or = [
                { email: { $regex: search, $options: 'i' } },
                { 'profile.firstName': { $regex: search, $options: 'i' } },
                { 'profile.lastName': { $regex: search, $options: 'i' } },
                { 'profile.phone': { $regex: search, $options: 'i' } }
            ];
        }

        if (role) {
            query.role = role;
        }

        if (isActive !== undefined) {
            query.isActive = isActive;
        }

        const [data, total] = await Promise.all([
            this.userModel
                .find(query)
                .select('-passwordHash')
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .exec(),
            this.userModel.countDocuments(query)
        ]);
        return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
    }

    async findById(id: string): Promise<UserDocument> {
        const user = await this.userModel.findById(id).select('-passwordHash').exec();
        if (!user) throw new NotFoundException('Utilisateur non trouvé');
        return user;
    }

    async updateRole(id: string, role: UserRole): Promise<UserDocument> {
        const user = await this.userModel
            .findByIdAndUpdate(id, { role }, { new: true })
            .select('-passwordHash')
            .exec();
        if (!user) throw new NotFoundException('Utilisateur non trouvé');
        return user;
    }

    async toggleActive(id: string): Promise<UserDocument> {
        const user = await this.findById(id);
        const updated = await this.userModel
            .findByIdAndUpdate(id, { isActive: !user.isActive }, { new: true })
            .select('-passwordHash')
            .exec();
        return updated!;
    }

    async updateProfile(id: string, dto: {
        firstName?: string;
        lastName?: string;
        phone?: string;
        avatar?: string;
        addresses?: any[];
    }): Promise<UserDocument> {
        const updateData: any = {};
        if (dto.firstName) updateData['profile.firstName'] = dto.firstName;
        if (dto.lastName) updateData['profile.lastName'] = dto.lastName;
        if (dto.phone) updateData['profile.phone'] = dto.phone;
        if (dto.avatar) updateData['profile.avatar'] = dto.avatar;
        if (dto.addresses) updateData['addresses'] = dto.addresses;

        const user = await this.userModel
            .findByIdAndUpdate(id, { $set: updateData }, { new: true })
            .select('-passwordHash')
            .exec();
        if (!user) throw new NotFoundException('Utilisateur non trouvé');
        return user;
    }

    async updateAddress(id: string, addresses: any[]): Promise<UserDocument> {
        const user = await this.userModel
            .findByIdAndUpdate(id, { addresses }, { new: true })
            .select('-passwordHash')
            .exec();
        if (!user) throw new NotFoundException('Utilisateur non trouvé');
        return user;
    }
}
