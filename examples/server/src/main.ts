import { NestFactory } from '@nest-boot/common';
import { ConfigService } from '@nest-boot/config';
import { Logger } from '@nest-boot/logger';

import { AppModule } from '@/app/app.module.js';

/**
 * Starts the example Nest application.
 */
async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    cors: true,
  });

  app.setGlobalPrefix('api', {
    exclude: ['/.well-known/{*path}', '/files/{*path}'],
  });

  const logger = await app.resolve(Logger);

  process.on('unhandledRejection', (err, promise) => {
    logger.error('Unhandled rejection exception', { err, promise });
  });

  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', { err });
  });

  app.useLogger(logger);

  app.enableShutdownHooks();

  const configService = app.get(ConfigService);
  await app.listen(configService.get('PORT', '4000'));
}

void bootstrap();
