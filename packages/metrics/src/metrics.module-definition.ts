import {
  ConfigurableModuleBuilder,
  createDynamicController,
} from "@nest-boot/common";
import { Controller, VERSION_NEUTRAL } from "@nestjs/common";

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
      const { path = "/metrics", decorators = [] } =
        resolveMetricsOptions(extras);
      return {
        ...definition,
        controllers: [
          ...(definition.controllers ?? []),
          createDynamicController(MetricsController, [
            ...decorators,
            Controller({ path, version: VERSION_NEUTRAL }),
          ]),
        ],
      };
    },
  )
  .build({});
