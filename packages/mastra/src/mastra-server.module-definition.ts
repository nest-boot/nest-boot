import { Mastra } from "@mastra/core/mastra";
import {
  BodyLimitMiddleware,
  JsonBodyMiddleware,
  MASTRA_OPTIONS,
  MastraExceptionFilter,
  MastraService,
  MastraThrottleGuard,
  RequestContextService,
  RequestTrackingInterceptor,
  RouteHandlerService,
  ShutdownService,
  StreamingInterceptor,
  TracingInterceptor,
} from "@mastra/nestjs";
import { GuardAuthorize } from "@nest-boot/auth";
import {
  ConfigurableModuleBuilder,
  createDynamicController,
} from "@nest-boot/common";
import {
  Controller,
  type DynamicModule,
  VERSION_NEUTRAL,
} from "@nestjs/common";

import { MastraController } from "./controllers/mastra.controller.js";
import {
  DEFAULT_MASTRA_SERVER_PREFIX,
  MASTRA_CONTROLLER_TYPE,
} from "./mastra.constants.js";
import { MastraModule } from "./mastra.module.js";
import { MastraStudioService } from "./services/mastra-studio.service.js";
import type { MastraServerModuleExtrasOptions } from "./types/mastra-server-module-extras-options.type.js";
import type { MastraServerModuleOptions } from "./types/mastra-server-module-options.type.js";
import { resolveMastraServerPrefix } from "./utils/resolve-mastra-server-prefix.util.js";
export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<
  Omit<MastraServerModuleOptions, keyof MastraServerModuleExtrasOptions>
>()
  .setClassMethodName("forRoot")
  .setExtras<Required<MastraServerModuleExtrasOptions>>(
    {
      path: DEFAULT_MASTRA_SERVER_PREFIX,
      decorators: [GuardAuthorize("manage", Mastra)],
      studio: true,
    },
    (definition, { path, decorators, studio }): DynamicModule => {
      const prefix = resolveMastraServerPrefix(path);
      const controller = createDynamicController(MastraController, [
        ...decorators,
        Controller({ path: prefix, version: VERSION_NEUTRAL }),
      ]);
      return {
        ...definition,
        imports: [...(definition.imports ?? []), MastraModule],
        controllers: [controller],
        providers: [
          ...(definition.providers ?? []),
          {
            provide: MASTRA_OPTIONS,
            inject: [Mastra, MODULE_OPTIONS_TOKEN],
            useFactory: (
              mastra: Mastra,
              options: MastraServerModuleOptions,
            ) => ({
              ...options,
              mastra,
              prefix,
              studio,
              auth: { enabled: false },
            }),
          },
          { provide: MASTRA_CONTROLLER_TYPE, useValue: controller },
          MastraStudioService,
          BodyLimitMiddleware,
          JsonBodyMiddleware,
          MastraExceptionFilter,
          MastraService,
          MastraThrottleGuard,
          RequestContextService,
          RequestTrackingInterceptor,
          RouteHandlerService,
          ShutdownService,
          StreamingInterceptor,
          TracingInterceptor,
        ],
      };
    },
  )
  .build({});
