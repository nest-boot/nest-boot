import { Logger } from '@nest-boot/logger';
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
  app.enableShutdownHooks();
  return app;
}
