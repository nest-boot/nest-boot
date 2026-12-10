# @nest-boot/common

Shared NestJS decorators, metadata constants, configurable module builder, conditional module loader, and synchronous controller configuration helpers used across Nest Boot packages.

## Starting a Nest application

Import `NestFactory` from `@nest-boot/common`. A Node.js process can attempt one bootstrap on its main thread, shared across HTTP apps, standalone contexts and standalone microservices. Start a fresh process after a failed bootstrap or `app.close()`. GraphQL enum metadata can survive both. Run CLI commands and [REPL sessions](../repl/README.md) in their own processes.

```ts
import { NestFactory } from "@nest-boot/common";

import { AppModule } from "./app/app.module.js";

const app = await NestFactory.create(AppModule);
await app.listen(3000);
```

## `ConfigurableModuleBuilder`

`ConfigurableModuleBuilder` extends Nest's `ConfigurableModuleBuilder` so `forRoot(options)` / `forRootAsync(options)` configures module options at most once per application while direct module imports (`imports: [XxxModule]`) share the same singleton `XxxCoreModule` providers.

Use `build({})` when `{}` is a valid default for the module. The generated synchronous method then accepts `forRoot()` and supplies those defaults to the options provider. Plain `build()` keeps the options argument required.

## `ConditionalModule`

Use `ConditionalModule.registerWhen(loader, options)` to conditionally load a self-contained module (controllers, resolvers, processors, schedulers, enhancers, or lifecycle hooks) via Nest DI without deadlocking asynchronous singleton configuration:

```ts
import { ConditionalModule } from "@nest-boot/common";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { MetricsModule } from "@nest-boot/metrics";

ConditionalModule.registerWhen(() => MetricsModule.forRoot(), {
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: (configService: ConfigService) =>
    configService.get("METRICS_ENABLED") === "true",
});
```

## `@Public()`

```ts
import { IS_PUBLIC_KEY, Public } from "@nest-boot/common";
```

Apply `@Public()` to a controller or route handler to mark it as publicly accessible (`IS_PUBLIC_KEY` metadata set to `true`), or `@Public(false)` to override a class-level marker on a specific handler.

## `configureController`

Use `configureController(BaseController, { path, decorators })` inside `ConfigurableModuleBuilder.setExtras()` to create an isolated controller subclass with custom route `path` and class `decorators` (including `@Public()`, `@UseGuards()`, `@UseInterceptors()`, `@UsePipes()`, and `@UseFilters()`) synchronously before NestJS scans module metadata:

```ts
import {
  ConfigurableModuleBuilder,
  configureController,
  Public,
} from "@nest-boot/common";

export const { ConfigurableModuleClass } =
  new ConfigurableModuleBuilder<WebhookModuleOptions>()
    .setClassMethodName("forRoot")
    .setExtras<{ path?: string; decorators?: readonly ClassDecorator[] }>(
      { path: "/webhooks", decorators: [Public()] },
      (definition, extras) => ({
        ...definition,
        controllers: [
          ...(definition.controllers ?? []),
          configureController(WebhookController, extras),
        ],
      }),
    )
    .build();
```
