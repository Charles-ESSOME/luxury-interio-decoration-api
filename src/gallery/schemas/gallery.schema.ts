import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { GALLERY_CATEGORIES } from '../../common/occasions';

export type GalleryDocument = GalleryItem & Document;

@Schema({ timestamps: true })
export class GalleryItem {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true, enum: ['image', 'video', 'iframe'] })
  type: string;

  @Prop({ required: true })
  url: string;

  @Prop({ required: true, enum: GALLERY_CATEGORIES })
  category: string;

  @Prop()
  socialLink?: string;

  @Prop({ default: true })
  isActive: boolean;
}

export const GallerySchema = SchemaFactory.createForClass(GalleryItem);
