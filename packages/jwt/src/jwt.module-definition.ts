import {
  ConfigurableModuleBuilder,
  createDynamicController,
  Public,
} from "@nest-boot/common";
import { Controller, VERSION_NEUTRAL } from "@nestjs/common";

import { JwksController } from "./controllers/jwks.controller.js";
import type { JwtModuleExtrasOptions } from "./interfaces/jwt-module-extras-options.interface.js";
import type { JwtModuleOptions } from "./interfaces/jwt-module-options.interface.js";
import { DEFAULT_JWKS_PATH } from "./jwt.constants.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<JwtModuleOptions>()
  .setClassMethodName("forRoot")
  .setExtras<JwtModuleExtrasOptions>(
    { path: undefined, decorators: undefined },
    (definition, { path = DEFAULT_JWKS_PATH, decorators = [Public()] }) => ({
      ...definition,
      controllers: [
        ...(definition.controllers ?? []),
        createDynamicController(JwksController, [
          ...decorators,
          Controller({ path, version: VERSION_NEUTRAL }),
        ]),
      ],
    }),
  )
  .build({});
