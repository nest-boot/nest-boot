# Bootstrap, Module Registration & Pino Options

## 1. Application Bootstrap (`src/main.ts`)

Buffer early startup logs and resolve the transient `Logger` once the container initializes:

```ts
import { Logger } from "@nest-boot/logger";
import { NestFactory } from "@nestjs/core";

import { AppModule } from "./app/app.module.js";

const app = await NestFactory.create(AppModule, { bufferLogs: true });
app.useLogger(await app.resolve(Logger));
app.setGlobalPrefix("api");
await app.listen(process.env.PORT ?? 4000);
```

## 2. Root Configuration & Feature Module Imports

Register `LoggerModule.forRoot()` (or `LoggerModule.forRoot(options)` / `forRootAsync(options)`) once in `AppModule`:

```ts
import { LoggerModule } from "@nest-boot/logger";
import { Module } from "@nestjs/common";

@Module({
  imports: [
    LoggerModule.forRoot({
      // This application hides every header and query parameter.
      redact: ["req.headers.*", "res.headers.*", "req.query.*"],
    }),
  ],
})
export class AppModule {}
```

Supported `LoggerModuleOptions` include `depth` (default `5`, clamped to `0..10`), `autoLogging`, `enabled`, `formatters`, `genReqId`, `redact`, `serializers`, `stream`, `timestamp`.

The default `req` serializer strips the query and fragment from `req.url`. The default redaction paths cover credential headers, response cookies, and common secret fields under `req.query`. A custom `req` serializer or `redact` setting replaces its respective default.

Built-in runtime behaviors:

- Registers a `"logger"` `RequestContext` middleware creating a child Pino logger tagged with `{ ctx: { id, type } }` (and `req`/`res` on HTTP requests) plus a global `LoggingInterceptor` adding `{ route: { path, controller, handler } }`.
- When `@nest-boot/graphql-logger` (`GraphQLLoggerModule.forRoot()`) is also registered in `AppModule`, GraphQL operations automatically assign `{ operation: { id, name, type } }`.
- When `NODE_ENV !== "production"`, requests carrying header `x-logging: false` skip automatic HTTP access logging.

In every domain module whose providers inject `Logger`, import static `LoggerModule` directly (never `.forRoot()` / `.forRootAsync()`):

```ts
@Module({
  imports: [DatabaseModule, LoggerModule],
  providers: [OrderRepository, OrderService],
  exports: [OrderService],
})
export class OrderModule {}
```

## 3. Custom Background Entrypoints

HTTP/GraphQL requests, `@nest-boot/queue` processors, `@nest-boot/schedule` cron handlers, and `@nest-boot/command` CLI commands already run inside an active `RequestContext`. For custom standalone event loops (such as raw TCP/Kafka listeners), establish a root context first:

```ts
import { RequestContext } from "@nest-boot/request-context";
import { ModuleRef } from "@nestjs/core";

await RequestContext.run(
  async () => {
    await handler.handleMessage(message);
  },
  { type: "consumer", moduleRef: app.get(ModuleRef) },
);
```
