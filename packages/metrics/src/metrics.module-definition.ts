import {
  ConfigurableModuleBuilder,
  configureController,
} from "@nest-boot/common";
import { RouterModule } from "@nestjs/core";

import { MetricsController } from "./controllers/metrics.controller.js";
import type { MetricsEndpointOptions } from "./interfaces/metrics-endpoint-options.interface.js";
import type { MetricsModuleOptions } from "./types/metrics-module-options.type.js";
import { resolveMetricsOptions } from "./utils/resolve-metrics-options.util.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<MetricsModuleOptions>()
  .setClassMethodName("forRoot")
  .setExtras<MetricsEndpointOptions>(
    { path: undefined, decorators: undefined },
    (definition, extras) => {
      const { path, decorators } = resolveMetricsOptions(extras);
      return {
        ...definition,
        imports: [
          ...(definition.imports ?? []),
          RouterModule.register([
            { path: path ?? "/metrics", module: definition.module },
          ]),
        ],
        controllers: [
          ...(definition.controllers ?? []),
          configureController(MetricsController, { decorators }),
        ],
      };
    },
  )
  .build({});
