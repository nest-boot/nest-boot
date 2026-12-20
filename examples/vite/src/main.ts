import { NestFactory } from "@nestjs/core";

import { AppModule } from "./app/app.module.js";

/** @returns The Nest application before Vite initializes it. */
export async function createApp() {
  const app = await NestFactory.create(AppModule, { abortOnError: false });
  app.enableShutdownHooks();
  return app;
}
