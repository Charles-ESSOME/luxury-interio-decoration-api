import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    rawBody: true,
  });
  const config = app.get(ConfigService);

  // Global validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // CORS
  app.enableCors({
    origin: [
      config.get<string>('FRONTEND_URL', 'http://localhost:4200'),
      'http://localhost:4203',
      config.get<string>('FRONTEND_URL', 'http://localhost:5300'),
      config.get<string>('ADMIN_URL', 'http://localhost:4201'),
      config.get<string>('ADMIN_URL', 'http://localhost:5200'),
    ],
    credentials: true,
  });

  // Swagger API Docs
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Dread-Locks-by-CM2 API')
    .setDescription('API du site e-commerce Dread-Locks-by-CM2')
    .setVersion('1.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'access-token',
    )
    .addTag('Auth', 'Authentification & OAuth')
    .addTag('Products', 'Catalogue produits')
    .addTag('Categories', 'Catégories produits')
    .addTag('Orders', 'Commandes')
    .addTag('Bookings', 'Réservations de services')
    .addTag('Services', 'Services de coiffure')
    .addTag('Reviews', 'Avis clients')
    .addTag('Admin', 'Administration')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api', app, document);

  const port = config.get<number>('APP_PORT', 3000);
  await app.listen(port);
  console.log(`🚀 Dread-Locks API démarrée sur http://localhost:${port}`);
  console.log(`📚 Swagger disponible sur http://localhost:${port}/api`);
}
bootstrap();
