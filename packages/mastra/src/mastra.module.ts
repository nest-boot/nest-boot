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
import {
  type DynamicModule,
  Global,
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
import { MASTRA_CONTROLLER_TYPE } from "./mastra.constants.js";
import { MastraManager } from "./mastra.manager.js";
import {
  ConfigurableModuleClass,
  MASTRA_MODULE_OPTIONS,
  type OPTIONS_TYPE,
} from "./mastra.module-definition.js";
import { MastraStudioMiddleware } from "./mastra-studio.middleware.js";
import type { MastraModuleAsyncOptions } from "./types/mastra-module-async-options.type.js";
import type { MastraModuleOptions } from "./types/mastra-module-options.type.js";
import { configureMastraMiddlewares } from "./utils/configure-mastra-middlewares.util.js";
import { extractMastraCoreConfig } from "./utils/extract-mastra-core-config.util.js";
import { normalizeMastraServerOptions } from "./utils/normalize-mastra-server-options.util.js";
import { resolveMastraControllerOptions } from "./utils/resolve-mastra-controller-options.util.js";

const MASTRA_SHARED_PROVIDERS: Provider[] = [
  {
    provide: MASTRA_MODULE_OPTIONS,
    useValue: {},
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
];

const MASTRA_SHARED_EXPORTS = [
  MASTRA_MODULE_OPTIONS,
  MASTRA,
  Mastra,
  MastraManager,
  MastraService,
];

/**
 * Global NestJS-native Mastra module.
 *
 * Runs in headless mode by default (sharing a single `Mastra` instance and
 * automatically discovering all singleton `BaseAgent` / `Agent` and
 * `BaseWorkflow` / `Workflow` providers). When `server` is enabled via `forRoot`
 * or `forRootAsync`, mounts a dynamic `MastraController` at `server.prefix`
 * (defaulting to `/api/mastra`) and bundled Mastra Studio at `${prefix}/studio`.
 */
@Global()
@Module({
  imports: [DiscoveryModule],
  providers: MASTRA_SHARED_PROVIDERS,
  exports: MASTRA_SHARED_EXPORTS,
})
export class MastraModule
  extends ConfigurableModuleClass
  implements NestModule
{
  constructor(
    @Inject(MASTRA_MODULE_OPTIONS)
    private readonly options: MastraModuleOptions,
    @Optional()
    @Inject(MASTRA_CONTROLLER_TYPE)
    private readonly controllerType?: Type<MastraController>,
  ) {
    super();
  }

  /**
   * Configures `MastraModule` synchronously. Headless unless `options.server` is
   * enabled (`true` or an options object with `enabled !== false`).
   * @param options - Synchronous Mastra module options
   * @returns Configured dynamic module
   */
  static override forRoot(options: typeof OPTIONS_TYPE): DynamicModule {
    const dynamicModule = super.forRoot(options);
    return normalizeMastraServerOptions(options.server).enabled
      ? this.withMastraController(dynamicModule)
      : dynamicModule;
  }

  /**
   * Configures `MastraModule` asynchronously. Headless unless the resolved
   * options enable `server` (`true` or an options object with `enabled !== false`).
   * @param options - Asynchronous Mastra module options
   * @returns Configured dynamic module
   */
  static override forRootAsync(
    options: MastraModuleAsyncOptions,
  ): DynamicModule {
    return this.withMastraController(super.forRootAsync(options));
  }

  private static withMastraController(
    dynamicModule: DynamicModule,
  ): DynamicModule {
    const { controller, provider } = createDynamicController(MastraController, {
      inject: [MASTRA_MODULE_OPTIONS],
      useFactory: (options: MastraModuleOptions) =>
        resolveMastraControllerOptions(options.server),
    });

    return {
      ...dynamicModule,
      controllers: [controller],
      providers: [
        ...(dynamicModule.providers ?? []),
        provider,
        {
          provide: MASTRA_CONTROLLER_TYPE,
          useExisting: provider.provide,
        },
      ],
    };
  }

  /**
   * Mounts Mastra Studio middleware at `${prefix}/studio` and Mastra JSON/body-limit
   * middleware scoped to the dynamic `MastraController` subclass when enabled.
   * @param consumer - NestJS middleware consumer
   */
  configure(consumer: MiddlewareConsumer): void {
    configureMastraMiddlewares(consumer, this.options, this.controllerType);
  }
}
