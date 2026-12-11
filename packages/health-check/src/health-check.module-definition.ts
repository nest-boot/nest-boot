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
  .setExtras<Required<HealthCheckModuleExtrasOptions>>(
    { path: "/health", decorators: [Public()] },
    (definition, { path, decorators }) => {
      if (typeof path !== "string" || !path.trim() || path.trim() !== path) {
        throw new Error("Health check path must be a non-empty trimmed string");
      }
      return {
        ...definition,
        controllers: [
          ...(definition.controllers ?? []),
          createDynamicController(HealthCheckController, [
            ...decorators,
            Controller({ path, version: VERSION_NEUTRAL }),
          ]),
        ],
      };
    },
  )
  .build({});
