import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";

import { AppModule } from "./app/app.module.js";

/**
 * Configures the HTTP application before initialization.
 * @returns The configured Nest application.
 */
export async function createApp() {
  const app = await NestFactory.create(AppModule, {
    rawBody: true,
    abortOnError: false,
  });
  app.enableShutdownHooks();
  return app;
}

/**
 * Starts the standalone HTTP listener.
 * @param app - Configured Nest application.
 */
export async function listen(app: INestApplication) {
  await app.listen(
    Number(process.env.PORT ?? 3101),
    process.env.HOST ?? "127.0.0.1",
  );
  console.log(await app.getUrl());
}
