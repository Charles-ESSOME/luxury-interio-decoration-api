import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument, UserRole } from './schemas/user.schema';

@Injectable()
export class UsersService {
    constructor(
        @InjectModel(User.name) private userModel: Model<UserDocument>
    ) { }

    async findAll(page = 1, limit = 20) {
        const [data, total] = await Promise.all([
            this.userModel
                .find()
                .select('-passwordHash')
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .exec(),
            this.userModel.countDocuments()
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
}
