import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';

/**
 * Application entry point. Boots the NestJS app and starts
 * listening for HTTP requests on the configured port.
 */
async function bootstrap() {
  // rawBody: needed to verify the signature of payment provider webhooks.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });

  // Behind the hosting platform's proxy: use the real client IP (rate limiting, audit log).
  if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);

  // Security headers (the API only returns JSON / files, so no CSP needed).
  app.use(helmet({ contentSecurityPolicy: false }));

  // Only the frontend origin(s) may call the API from a browser.
  app.enableCors({
    origin: (process.env.FRONTEND_URL ?? 'http://localhost:5173').split(','),
    credentials: true,
    exposedHeaders: ['Content-Disposition'],
  });

  // Reject unknown fields and convert query / body values to the DTO types.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new PrismaExceptionFilter());

  // Interactive API documentation at /docs (off in production unless ENABLE_DOCS=true).
  if (
    process.env.NODE_ENV !== 'production' ||
    process.env.ENABLE_DOCS === 'true'
  ) {
    const config = new DocumentBuilder()
      .setTitle('DenTh API')
      .setDescription('Dental clinic management - REST API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config));
  }

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
