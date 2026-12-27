import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from './schemas/user.schema';

@Injectable()
export class UsersService {
    constructor(
        @InjectModel(User.name) private userModel: Model<UserDocument>
    ) { }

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
