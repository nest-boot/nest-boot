import { NestFactory } from "@nest-boot/common";

import { AppModule } from "./app/app.module.js";

const app = await NestFactory.create(AppModule, { rawBody: true });
app.enableShutdownHooks();
await app.listen(
  Number(process.env.PORT ?? 3101),
  process.env.HOST ?? "127.0.0.1",
);
console.log(await app.getUrl());
