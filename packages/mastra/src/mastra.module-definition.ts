import {
  ConfigurableModuleBuilder,
  configureController,
} from "@nest-boot/common";
import type { DynamicModule, Provider } from "@nestjs/common";

import { MastraController } from "./controllers/mastra.controller.js";
import type { MastraModuleExtras } from "./interfaces/mastra-module-extras.interface.js";
import {
  MASTRA_CONTROLLER_TYPE,
  MASTRA_EXTRAS_TOKEN,
} from "./mastra.constants.js";
import type { MastraModuleOptions } from "./types/mastra-module-options.type.js";
import { resolveMastraControllerOptions } from "./utils/resolve-mastra-controller-options.util.js";
import { resolveMastraOptions } from "./utils/resolve-mastra-options.util.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<MastraModuleOptions>()
  .setClassMethodName("forRoot")
  .setExtras<MastraModuleExtras>(
    { server: undefined, studio: undefined },
    (definition, extras) => {
      resolveMastraOptions(undefined, extras);
      const controllerOptions = resolveMastraControllerOptions(extras.server);
      const configuredController = controllerOptions
        ? configureController(MastraController, controllerOptions)
        : undefined;

      const hostProviders: Provider[] = [
        { provide: MASTRA_EXTRAS_TOKEN, useValue: extras },
        ...(configuredController
          ? [
              {
                provide: MASTRA_CONTROLLER_TYPE,
                useValue: configuredController,
              },
            ]
          : []),
      ];
      const extrasHost: DynamicModule = {
        global: true,
        module: class MastraExtrasHostModule {},
        providers: hostProviders,
        exports: [
          MASTRA_EXTRAS_TOKEN,
          ...(configuredController ? [MASTRA_CONTROLLER_TYPE] : []),
        ],
      };

      return {
        ...definition,
        imports: [...(definition.imports ?? []), extrasHost],
        ...(configuredController
          ? {
              controllers: [
                ...(definition.controllers ?? []),
                configuredController,
              ],
            }
          : {}),
      };
    },
  )
  .build({});
