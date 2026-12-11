import {
  ConfigurableModuleBuilder,
  createDynamicController,
  Public,
} from "@nest-boot/common";
import { Controller, VERSION_NEUTRAL } from "@nestjs/common";

import { HealthCheckController } from "./controllers/health-check.controller.js";
import type { HealthCheckModuleExtrasOptions } from "./interfaces/health-check-module-extras-options.interface.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<object>()
  .setClassMethodName("forRoot")
  .setExtras<HealthCheckModuleExtrasOptions>(
    { path: undefined, decorators: undefined },
    (definition, { path = "/health", decorators = [Public()] }) => ({
      ...definition,
      controllers: [
        ...(definition.controllers ?? []),
        createDynamicController(HealthCheckController, [
          ...decorators,
          Controller({ path, version: VERSION_NEUTRAL }),
        ]),
      ],
    }),
  )
  .build({});
