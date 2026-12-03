import { createDynamicController } from "@nest-boot/common";
import { Module } from "@nestjs/common";
import { LazyModuleLoader } from "@nestjs/core";
import {
  HealthCheckService as TerminusHealthCheckService,
  TerminusModule,
} from "@nestjs/terminus";

import { HealthCheckController } from "./controllers/health-check.controller.js";
import { MODULE_OPTIONS_TOKEN } from "./health-check.module-definition.js";
import { HealthCheckRegistry } from "./health-check.registry.js";
import type { HealthCheckModuleOptions } from "./interfaces/health-check-module-options.interface.js";
import { HealthCheckService } from "./services/health-check.service.js";
import { resolveHealthCheckOptions } from "./utils/resolve-health-check-options.util.js";

const TERMINUS_SERVICE_BRIDGE = Symbol("TERMINUS_SERVICE_BRIDGE");

const healthCheckController = createDynamicController(HealthCheckController, {
  inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
  useFactory: (options?: HealthCheckModuleOptions) =>
    resolveHealthCheckOptions(options),
});

/** Internal singleton core module providing health check registry and dynamic `/health` route. */
@Module({
  controllers: [healthCheckController.controller],
  providers: [
    {
      provide: HealthCheckRegistry,
      inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: HealthCheckModuleOptions) =>
        new HealthCheckRegistry(resolveHealthCheckOptions(options).enabled),
    },
    {
      provide: HealthCheckService,
      inject: [
        LazyModuleLoader,
        HealthCheckRegistry,
        { token: MODULE_OPTIONS_TOKEN, optional: true },
      ],
      useFactory: async (
        lazyModuleLoader: LazyModuleLoader,
        registry: HealthCheckRegistry,
        options?: HealthCheckModuleOptions,
      ): Promise<HealthCheckService | null> => {
        if (!resolveHealthCheckOptions(options).enabled) {
          return null;
        }
        class TerminusBridgeModule {}
        Module({
          imports: [TerminusModule],
          providers: [
            {
              provide: TERMINUS_SERVICE_BRIDGE,
              inject: [TerminusHealthCheckService],
              useFactory: (service: TerminusHealthCheckService) => service,
            },
          ],
        })(TerminusBridgeModule);
        // Resolve through a dedicated bridge module so Nest's Injector awaits
        // `TerminusHealthCheckService` construction even when the application
        // also imports bare `TerminusModule` later in the root module graph.
        const bridgeRef = await lazyModuleLoader.load(
          () => TerminusBridgeModule,
        );
        const terminusHealthCheckService =
          bridgeRef.get<TerminusHealthCheckService>(TERMINUS_SERVICE_BRIDGE, {
            strict: true,
          });
        return new HealthCheckService(terminusHealthCheckService, registry);
      },
    },
    healthCheckController.provider,
  ],
  exports: [HealthCheckService, HealthCheckRegistry],
})
export class HealthCheckCoreModule {}
