import {
  ConfigurableModuleBuilder,
  configureController,
} from "@nest-boot/common";
import { RouterModule } from "@nestjs/core";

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
      const { path, decorators } = resolveHealthCheckOptions(extras);
      return {
        ...definition,
        imports: [
          ...(definition.imports ?? []),
          RouterModule.register([{ path, module: definition.module }]),
        ],
        controllers: [
          ...(definition.controllers ?? []),
          configureController(HealthCheckController, { decorators }),
        ],
      };
    },
  )
  .build({});
