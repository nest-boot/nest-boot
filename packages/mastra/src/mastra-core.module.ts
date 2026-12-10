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
import type { MastraModuleExtras } from "./interfaces/mastra-module-extras.interface.js";
import {
  MASTRA_CONTROLLER_TYPE,
  MASTRA_EXTRAS_TOKEN,
  MODULE_OPTIONS_TOKEN,
} from "./mastra.constants.js";
import { MastraManager } from "./mastra.manager.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./mastra.module-definition.js";
import { MastraStudioMiddleware } from "./mastra-studio.middleware.js";
import type { MastraModuleOptions } from "./types/mastra-module-options.type.js";
import type { ResolvedMastraModuleOptions } from "./types/resolved-mastra-module-options.type.js";
import { configureMastraMiddlewares } from "./utils/configure-mastra-middlewares.util.js";
import { extractMastraCoreConfig } from "./utils/extract-mastra-core-config.util.js";
import { normalizeMastraServerOptions } from "./utils/normalize-mastra-server-options.util.js";

const MASTRA_PROVIDERS: Provider[] = [
  {
    provide: MODULE_OPTIONS_TOKEN,
    inject: [
      { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
      { token: MASTRA_EXTRAS_TOKEN, optional: true },
    ],
    useFactory: (
      options?: MastraModuleOptions,
      extras?: MastraModuleExtras,
    ): ResolvedMastraModuleOptions => ({ ...options, ...extras }),
  },
  {
    provide: Mastra,
    inject: [MODULE_OPTIONS_TOKEN, ConfigService],
    useFactory: (
      options: ResolvedMastraModuleOptions,
      configService: ConfigService,
    ) => new Mastra(extractMastraCoreConfig(options, configService)),
  },
  {
    provide: MASTRA,
    useExisting: Mastra,
  },
  {
    provide: MASTRA_OPTIONS,
    inject: [Mastra, MODULE_OPTIONS_TOKEN],
    useFactory: (
      mastra: Mastra,
      options: ResolvedMastraModuleOptions,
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
];

/** Singleton core module hosting the Mastra instance, manager, and shared server providers. */
@Module({
  imports: [ConfigModule, DiscoveryModule],
  providers: MASTRA_PROVIDERS,
  exports: [
    MODULE_OPTIONS_TOKEN,
    MASTRA,
    MASTRA_OPTIONS,
    Mastra,
    MastraService,
    RouteHandlerService,
    RequestContextService,
    ShutdownService,
    MastraThrottleGuard,
    TracingInterceptor,
    StreamingInterceptor,
    RequestTrackingInterceptor,
    MastraExceptionFilter,
  ],
})
export class MastraCoreModule implements NestModule {
  constructor(
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: ResolvedMastraModuleOptions = {},
    @Optional()
    @Inject(MASTRA_CONTROLLER_TYPE)
    private readonly controllerType?: Type<MastraController>,
  ) {}

  /**
   * Mounts Mastra Studio middleware at `${prefix}/studio` and Mastra JSON/body-limit
   * middleware scoped to the configured `MastraController` subclass when enabled.
   * @param consumer - NestJS middleware consumer.
   */
  configure(consumer: MiddlewareConsumer): void {
    configureMastraMiddlewares(consumer, this.options, this.controllerType);
  }
}
