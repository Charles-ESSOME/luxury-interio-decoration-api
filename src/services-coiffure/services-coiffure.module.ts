import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Service, ServiceSchema } from './schemas/service.schema';
import { ServicesCoiffureService } from './services-coiffure.service';
import { ServicesCoiffureController } from './services-coiffure.controller';

@Module({
    imports: [
        MongooseModule.forFeature([{ name: Service.name, schema: ServiceSchema }]),
    ],
    controllers: [ServicesCoiffureController],
    providers: [ServicesCoiffureService],
    exports: [MongooseModule, ServicesCoiffureService],
})
export class ServiceCoiffurePlaceholderModule { }
