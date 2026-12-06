import { type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { ProblemDetailsFilter } from './common/problem-details.filter';
import type { AppConfig } from './config/env';

/** Builds the Nest app with the same middleware in production and tests. */
export async function createApp(config: AppConfig): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(config), {
    bufferLogs: true,
    bodyParser: true,
    // Webhook signatures are computed over the exact bytes received.
    rawBody: true,
  });
  app.useLogger(app.get(Logger));
  // Behind Vercel every request comes from the platform's proxy. Without this, req.ip is the
  // proxy's address, so per-IP rate limits would lump all visitors together.
  if (config.trustProxy) app.set('trust proxy', true);
  // Photo and logo uploads arrive as raw image bytes. Hosting may cap bodies lower (Vercel: 4.5 MB);
  // the web app shrinks large photos in the browser before sending them.
  app.useBodyParser('raw', {
    type: ['image/*', 'application/pdf', 'application/octet-stream'],
    limit: '15mb',
  });
  // Spreadsheet imports send up to 500 rows per request.
  app.useBodyParser('json', { limit: '2mb' });
  app.use(helmet());
  app.use(cookieParser());
  // Signed-in responses carry private data: never let a shared cache keep them. Routes that
  // set their own Cache-Control (public images, site content) overwrite this default.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.headers.authorization) res.setHeader('Cache-Control', 'private, no-store');
    next();
  });
  app.enableCors({ origin: config.corsOrigins, credentials: true });
  app.setGlobalPrefix('v1', { exclude: ['health/live', 'health/ready'] });
  app.useGlobalFilters(new ProblemDetailsFilter());
  app.enableShutdownHooks();
  return app;
}
