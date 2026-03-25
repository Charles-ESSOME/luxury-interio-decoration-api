import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import { Readable } from 'stream';

@Injectable()
export class UploadsService {
  constructor() {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'dztmegbny',
      api_key: process.env.CLOUDINARY_API_KEY || '234359186853442',
      api_secret: process.env.CLOUDINARY_API_SECRET || '-2gSrFbVxmt5E7Lz6s8OnCI9P5A',
    });
  }

  async uploadImage(file: Express.Multer.File, folder: string = 'dreadlocks'): Promise<{ url: string; public_id: string }> {
    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder,
          format: 'webp',
          quality: 'auto',
          fetch_format: 'auto', // Optimisation CDN par défaut
        },
        (error, result) => {
          if (error) return reject(new InternalServerErrorException('Erreur Cloudinary: ' + error.message));
          if (!result) return reject(new InternalServerErrorException('Unknown upload error'));
          resolve({
            url: result.secure_url,
            public_id: result.public_id,
          });
        },
      );

      // Create a readable stream from the buffer
      const readable = new Readable();
      readable.push(file.buffer);
      readable.push(null);
      readable.pipe(uploadStream);
    });
  }
}
