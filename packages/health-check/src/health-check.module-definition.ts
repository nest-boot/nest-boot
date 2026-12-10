import {
  ConfigurableModuleBuilder,
  configureController,
} from "@nest-boot/common";

import { HealthCheckController } from "./controllers/health-check.controller.js";
import type { HealthCheckModuleOptions } from "./interfaces/health-check-module-options.interface.js";
import { resolveHealthCheckOptions } from "./utils/resolve-health-check-options.util.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<object>()
  .setClassMethodName("forRoot")
  .setExtras<HealthCheckModuleOptions>(
    { path: undefined, decorators: undefined },
    (definition, extras) => {
      const resolved = resolveHealthCheckOptions(extras);
      return {
        ...definition,
        controllers: [
          ...(definition.controllers ?? []),
          configureController(HealthCheckController, resolved),
        ],
      };
    },
  )
  .build({});
