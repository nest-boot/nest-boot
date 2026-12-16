import { ConfigService } from '@nest-boot/config';
import { Logger } from '@nest-boot/logger';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from '@/app/app.module.js';

/** @returns The configured HTTP application before route registration. */
export async function createApp() {
  const app = await NestFactory.create(AppModule, {
    abortOnError: false,
    bufferLogs: true,
    rawBody: true,
  });
  app.useLogger(await app.resolve(Logger));
  return app;
}

/**
 * Starts the production listener and installs process-level handlers once.
 * @param app - Configured HTTP application.
 */
export async function listen(app: INestApplication) {
  const logger = await app.resolve(Logger);
  process.on('unhandledRejection', (err, promise) => {
    logger.error('Unhandled rejection exception', { err, promise });
  });
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', { err });
  });
  app.enableShutdownHooks();
  const config = app.get(ConfigService);
  await app.listen(
    Number(config.get('PORT', '3000')),
    config.get('HOST', '127.0.0.1'),
  );
}
