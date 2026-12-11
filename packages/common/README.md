# @nest-boot/common

Shared NestJS decorators, metadata constants, configurable module builder, and synchronous controller configuration helpers used across Nest Boot packages.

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

Declare optional extras keys in the first argument to `setExtras()`. Apply defaults in the transform so omitted fields and explicit `undefined` behave the same.

The third argument to a `setExtras()` transform is the dynamic module that holds the options providers. Use it to register and export values needed by the singleton core module.

Use `build({})` when `{}` is a valid default for the module. The generated synchronous method then accepts `forRoot()` and supplies those defaults to the options provider. Plain `build()` keeps the options argument required.

## `@Public()`

```ts
import { IS_PUBLIC_KEY, Public } from "@nest-boot/common";
```

Apply `@Public()` to a controller or route handler to mark it as publicly accessible (`IS_PUBLIC_KEY` metadata set to `true`), or `@Public(false)` to override a class-level marker on a specific handler.

## `createDynamicController`

Use `createDynamicController` to decorate a controller subclass before Nest scans the routes. Decorators cannot replace the controller class. The final `Controller()` sets the controller options, including scope and host.

```ts
import {
  ConfigurableModuleBuilder,
  createDynamicController,
  Public,
} from "@nest-boot/common";
import { Controller, VERSION_NEUTRAL } from "@nestjs/common";

export const { ConfigurableModuleClass } =
  new ConfigurableModuleBuilder<WebhookModuleOptions>()
    .setClassMethodName("forRoot")
    .setExtras<{ path?: string; decorators?: readonly ClassDecorator[] }>(
      { path: undefined, decorators: undefined },
      (definition, { path = "/webhooks", decorators = [Public()] }) => ({
        ...definition,
        controllers: [
          ...(definition.controllers ?? []),
          createDynamicController(WebhookController, [
            ...decorators,
            Controller({ path, version: VERSION_NEUTRAL }),
          ]),
        ],
      }),
    )
    .build();
```
