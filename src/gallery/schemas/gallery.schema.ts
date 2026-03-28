import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type GalleryDocument = GalleryItem & Document;

@Schema({ timestamps: true })
export class GalleryItem {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true, enum: ['image', 'video', 'iframe'] })
  type: string;

  @Prop({ required: true })
  url: string;

  @Prop({ required: true, enum: ['salon', 'chambre', 'decoration', 'conseils'] })
  category: string;

  @Prop()
  socialLink?: string;

  @Prop({ default: true })
  isActive: boolean;
}

export const GallerySchema = SchemaFactory.createForClass(GalleryItem);
