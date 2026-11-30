import { JwtService } from '@nest-boot/jwt';
import { Logger } from '@nest-boot/logger';
import { ZodValidationPipe } from '@nest-boot/validator';
import { RequestMethod } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { json } from 'express';

import { AppModule } from '@/app/app.module.js';

/**
 * Starts the example Nest application.
 */
async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    cors: true,
  });

  // Leave room for a 2 MiB custom field list and its GraphQL request envelope.
  app.use('/api/graphql', json({ limit: '4mb' }));

  const { jwksPath } = app.get(JwtService);
  app.setGlobalPrefix('api', {
    exclude: [{ path: jwksPath, method: RequestMethod.GET }],
  });

  const logger = await app.resolve(Logger);

  process.on('unhandledRejection', (err, promise) => {
    logger.error('Unhandled rejection exception', { err, promise });
  });

  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', { err });
  });

  app.useLogger(logger);

  app.useGlobalPipes(new ZodValidationPipe());

  app.enableShutdownHooks();

  await app.listen(process.env.PORT ?? 4000);
}

void bootstrap();
