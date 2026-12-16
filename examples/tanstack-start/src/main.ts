import { NestFactory } from "@nest-boot/common";
import type { INestApplication } from "@nestjs/common";

import { AppModule } from "./app/app.module.js";

/**
 * Configures the HTTP application before initialization.
 * @param factory - Application factory for the current process.
 * @returns The configured Nest application.
 */
export async function createApp(factory = NestFactory) {
  const app = await factory.create(AppModule, {
    rawBody: true,
    abortOnError: false,
  });
  return app;
}

/**
 * Starts the standalone HTTP listener.
 * @param app - Configured Nest application.
 */
export async function listen(app: INestApplication) {
  app.enableShutdownHooks();
  await app.listen(
    Number(process.env.PORT ?? 3101),
    process.env.HOST ?? "127.0.0.1",
  );
  console.log(await app.getUrl());
}
