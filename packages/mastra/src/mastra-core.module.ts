import { Mastra } from "@mastra/core/mastra";
import {
  BodyLimitMiddleware,
  JsonBodyMiddleware,
  MASTRA,
  MASTRA_OPTIONS,
  MastraExceptionFilter,
  type MastraModuleOptions as MastraCoreModuleOptions,
  MastraService,
  MastraThrottleGuard,
  RequestContextService,
  RequestTrackingInterceptor,
  RouteHandlerService,
  ShutdownService,
  StreamingInterceptor,
  TracingInterceptor,
} from "@mastra/nestjs";
import { createDynamicController } from "@nest-boot/common";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import {
  Inject,
  type MiddlewareConsumer,
  Module,
  type NestModule,
  Optional,
  type Provider,
  type Type,
} from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";

import { MastraController } from "./controllers/mastra.controller.js";
import {
  MASTRA_CONTROLLER_TYPE,
  MASTRA_MODULE_OPTIONS,
} from "./mastra.constants.js";
import { MastraManager } from "./mastra.manager.js";
import { BASE_MASTRA_MODULE_OPTIONS } from "./mastra.module-definition.js";
import { MastraStudioMiddleware } from "./mastra-studio.middleware.js";
import type { MastraModuleOptions } from "./types/mastra-module-options.type.js";
import { configureMastraMiddlewares } from "./utils/configure-mastra-middlewares.util.js";
import { extractMastraCoreConfig } from "./utils/extract-mastra-core-config.util.js";
import { normalizeMastraServerOptions } from "./utils/normalize-mastra-server-options.util.js";
import { resolveMastraControllerOptions } from "./utils/resolve-mastra-controller-options.util.js";

const mastraController = createDynamicController(MastraController, {
  inject: [MASTRA_MODULE_OPTIONS],
  useFactory: (options: MastraModuleOptions) =>
    resolveMastraControllerOptions(options.server),
});

const MASTRA_PROVIDERS: Provider[] = [
  {
    provide: MASTRA_MODULE_OPTIONS,
    inject: [
      { token: BASE_MASTRA_MODULE_OPTIONS, optional: true },
      ConfigService,
    ],
    useFactory: (options?: MastraModuleOptions) => options ?? {},
  },
  {
    provide: Mastra,
    inject: [MASTRA_MODULE_OPTIONS],
    useFactory: (options: MastraModuleOptions) =>
      new Mastra(extractMastraCoreConfig(options)),
  },
  {
    provide: MASTRA,
    useExisting: Mastra,
  },
  {
    provide: MASTRA_OPTIONS,
    inject: [Mastra, MASTRA_MODULE_OPTIONS],
    useFactory: (
      mastra: Mastra,
      options: MastraModuleOptions,
    ): MastraCoreModuleOptions => ({
      ...normalizeMastraServerOptions(options.server).serverOptions,
      mastra,
      // NestJS guards own authorization; disable the upstream server auth layer.
      auth: { enabled: false },
    }),
  },
  MastraService,
  RouteHandlerService,
  RequestContextService,
  ShutdownService,
  BodyLimitMiddleware,
  JsonBodyMiddleware,
  MastraThrottleGuard,
  TracingInterceptor,
  StreamingInterceptor,
  RequestTrackingInterceptor,
  MastraExceptionFilter,
  MastraManager,
  MastraStudioMiddleware,
  mastraController.provider,
  {
    provide: MASTRA_CONTROLLER_TYPE,
    useExisting: mastraController.provider.provide,
  },
];

/** Singleton core module hosting the Mastra instance, manager, and optional HTTP controller. */
@Module({
  imports: [ConfigModule, DiscoveryModule],
  controllers: [mastraController.controller],
  providers: MASTRA_PROVIDERS,
  exports: [
    MASTRA_MODULE_OPTIONS,
    MASTRA,
    Mastra,
    MastraManager,
    MastraService,
  ],
})
export class MastraCoreModule implements NestModule {
  constructor(
    @Inject(MASTRA_MODULE_OPTIONS)
    private readonly options: MastraModuleOptions = {},
    @Optional()
    @Inject(MASTRA_CONTROLLER_TYPE)
    private readonly controllerType?: Type<MastraController>,
  ) {}

  /**
   * Mounts Mastra Studio middleware at `${prefix}/studio` and Mastra JSON/body-limit
   * middleware scoped to the dynamic `MastraController` subclass when enabled.
   * @param consumer - NestJS middleware consumer
   */
  configure(consumer: MiddlewareConsumer): void {
    configureMastraMiddlewares(consumer, this.options, this.controllerType);
  }
}
