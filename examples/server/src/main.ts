import { ConfigService } from '@nest-boot/config';
import { JwtService } from '@nest-boot/jwt';
import { Logger } from '@nest-boot/logger';
import { ZodValidationPipe } from '@nest-boot/validator';
import { RequestMethod } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from '@/app/app.module.js';

/**
 * Starts the example Nest application.
 */
async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    cors: true,
  });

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

  const configService = app.get(ConfigService);
  await app.listen(configService.get<string | number>('PORT', 4000));
}

void bootstrap();
