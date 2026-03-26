import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { ApiProperty } from '@nestjs/swagger';

export type UserDocument = User & Document;

export enum UserRole {
    CLIENT = 'client',
    ADMIN = 'admin',
}

@Schema({ timestamps: true })
export class User {
    @ApiProperty()
    @Prop({ required: true, unique: true, lowercase: true, trim: true })
    email: string;

    @Prop({ select: false })
    passwordHash?: string;

    @Prop({ type: String, enum: UserRole, default: UserRole.CLIENT })
    role: UserRole;

    @Prop({ type: Object })
    profile: {
        firstName: string;
        lastName: string;
        phone: string;
        avatar?: string;
    };

    @Prop([
        {
            label: String,
            street: String,
            city: String,
            country: String,
            zip: String,
            isDefault: { type: Boolean, default: false },
        },
    ])
    addresses: Array<{
        label: string;
        street: string;
        city: string;
        country: string;
        zip: string;
        isDefault: boolean;
    }>;

    @Prop()
    googleId?: string;

    @Prop([String])
    wishlist: string[];

    @Prop({ default: true })
    isActive: boolean;

    @Prop()
    resetPasswordToken?: string;

    @Prop()
    resetPasswordExpires?: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);
