import { Mastra } from "@mastra/core/mastra";
import {
  BodyLimitMiddleware,
  JsonBodyMiddleware,
  MASTRA_OPTIONS,
  MastraExceptionFilter,
  MastraThrottleGuard,
  RequestContextService,
  RequestTrackingInterceptor,
  StreamingInterceptor,
  TracingInterceptor,
} from "@mastra/nestjs";
import { GuardAuthorize } from "@nest-boot/auth";
import {
  ConfigurableModuleBuilder,
  configureController,
} from "@nest-boot/common";
import type { DynamicModule } from "@nestjs/common";
import { RouterModule } from "@nestjs/core";

import { MastraController } from "./controllers/mastra.controller.js";
import { MASTRA_CONTROLLER_TYPE } from "./mastra.constants.js";
import { MastraModule } from "./mastra.module.js";
import { MastraStudioService } from "./services/mastra-studio.service.js";
import type { MastraServerModuleOptions } from "./types/mastra-server-module-options.type.js";
import { resolveMastraServerPrefix } from "./utils/resolve-mastra-server-prefix.util.js";
export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<
  Omit<MastraServerModuleOptions, "path" | "decorators" | "studio">
>()
  .setClassMethodName("forRoot")
  .setExtras<Pick<MastraServerModuleOptions, "path" | "decorators" | "studio">>(
    { path: undefined, decorators: undefined, studio: true },
    (definition, extras): DynamicModule => {
      const prefix = resolveMastraServerPrefix(extras.path);
      const controller = configureController(MastraController, {
        decorators: extras.decorators ?? [GuardAuthorize("manage", Mastra)],
      });
      const optionsHost: DynamicModule = {
        module: class MastraServerOptionsModule {},
        global: true,
        imports: [MastraModule],
        providers: [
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
              studio: extras.studio !== false,
              auth: { enabled: false },
            }),
          },
        ],
        exports: [MASTRA_OPTIONS],
      };
      return {
        ...definition,
        imports: [
          ...(definition.imports ?? []),
          optionsHost,
          RouterModule.register([{ path: prefix, module: definition.module }]),
        ],
        controllers: [controller],
        providers: [
          ...(definition.providers ?? []),
          { provide: MASTRA_CONTROLLER_TYPE, useValue: controller },
          MastraStudioService,
          BodyLimitMiddleware,
          JsonBodyMiddleware,
          MastraExceptionFilter,
          MastraThrottleGuard,
          RequestContextService,
          RequestTrackingInterceptor,
          StreamingInterceptor,
          TracingInterceptor,
        ],
      };
    },
  )
  .build({});
