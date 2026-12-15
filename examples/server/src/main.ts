import { NestFactory } from '@nest-boot/common';
import { ConfigService } from '@nest-boot/config';
import { DEFAULT_JWKS_PATH } from '@nest-boot/jwt';
import { Logger } from '@nest-boot/logger';
import { RequestMethod } from '@nestjs/common';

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
    exclude: [
      { path: DEFAULT_JWKS_PATH, method: RequestMethod.GET },
      {
        path: '/.well-known/oauth-authorization-server/{*issuer}',
        method: RequestMethod.ALL,
      },
      {
        path: '/.well-known/oauth-protected-resource',
        method: RequestMethod.ALL,
      },
      {
        path: '/.well-known/oauth-protected-resource/{*resource}',
        method: RequestMethod.ALL,
      },
    ],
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
