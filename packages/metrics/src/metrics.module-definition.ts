import {
  ConfigurableModuleBuilder,
  createDynamicController,
} from "@nest-boot/common";
import { Controller, VERSION_NEUTRAL } from "@nestjs/common";

import { MetricsController } from "./controllers/metrics.controller.js";
import type { MetricsModuleExtrasOptions } from "./interfaces/metrics-module-extras-options.interface.js";
import type { MetricsModuleOptions } from "./types/metrics-module-options.type.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<MetricsModuleOptions>()
  .setClassMethodName("forRoot")
  .setExtras<MetricsModuleExtrasOptions>(
    { path: undefined, decorators: undefined },
    (definition, { path = "/metrics", decorators = [] }) => ({
      ...definition,
      controllers: [
        ...(definition.controllers ?? []),
        createDynamicController(MetricsController, [
          ...decorators,
          Controller({ path, version: VERSION_NEUTRAL }),
        ]),
      ],
    }),
  )
  .build({});
