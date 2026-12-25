import 'reflect-metadata';
import * as net from 'net';
import * as dns from 'dns';

try {
  dns.setDefaultResultOrder('ipv4first');
  if (typeof (net as any).setDefaultAutoSelectFamily === 'function') {
    (net as any).setDefaultAutoSelectFamily(false);
  }
} catch {}

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Logger, ValidationPipe } from '@nestjs/common';
import * as cookieParser from 'cookie-parser';
import * as compression from 'compression';
import * as express from 'express';
import * as path from 'path';
import * as fs from 'fs';
import { AppModule } from './app.module';

function resolveImageDir(): string {
  let cur = path.resolve(process.cwd());
  while (cur !== path.parse(cur).root) {
    if (fs.existsSync(path.join(cur, 'pnpm-workspace.yaml'))) {
      const dir = path.join(cur, 'storage', 'images');
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      return dir;
    }
    cur = path.dirname(cur);
  }
  const dir = path.resolve(process.cwd(), 'storage', 'images');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  // Configure reverse proxy trust for real client IP extraction behind Nginx
  const expressApp = app.getHttpAdapter().getInstance() as express.Application;
  expressApp.set('trust proxy', 1);

  // Compression middleware - strictly excludes audio streaming to preserve Range seeking & avoid CPU waste
  app.use(
    compression({
      filter: (req: express.Request, res: express.Response) => {
        if (
          req.headers['range'] ||
          req.path.includes('/stream') ||
          req.path.includes('/audio')
        ) {
          return false;
        }
        return compression.filter(req, res);
      },
    }),
  );

  const imageDir = resolveImageDir();
  // Serve static images on both /images and /api/images with immutable cache headers & nosniff
  const staticImageOptions = {
    maxAge: '30d',
    setHeaders: (res: any) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  };
  app.use('/images', express.static(imageDir, staticImageOptions));
  app.use('/api/images', express.static(imageDir, staticImageOptions));

  app.setGlobalPrefix('api');
  const parseCookies = (cookieParser as any).default || cookieParser;
  app.use(parseCookies());

  // Strict Request Payload Limits (2MB for JSON/form; file uploads handled via Multer limits)
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Global Validation Pipe with payload stripping & transformation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const configService = app.get(ConfigService);

  // Secure CORS with explicit trusted origins
  const corsOriginEnv = configService.get<string>('CORS_ORIGIN');
  const appBaseUrl = configService.get<string>('APP_BASE_URL', 'http://localhost:3000');
  const allowedOrigins = corsOriginEnv
    ? corsOriginEnv.split(',').map((o) => o.trim())
    : [appBaseUrl, 'http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost', 'http://localhost:80'];

  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
        callback(null, true);
      } else {
        logger.warn(`CORS rejected cross-origin request from: ${origin}`);
        callback(new Error(`Origin ${origin} not permitted by CORS policy`));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Range',
      'x-session-id',
      'x-admin-session',
      'x-telegram-bot-api-secret-token',
    ],
    exposedHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length', 'Retry-After'],
  });

  const rawPort = configService.get('PORT', 4000);
  const port = Number(rawPort) || 4000;

  await app.listen(port);
  logger.log(`Muslim Cave API server is running on port ${port} (prefix: /api)`);
  logger.log(`Serving static images from: ${imageDir}`);
}

bootstrap();
