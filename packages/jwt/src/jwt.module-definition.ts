import {
  ConfigurableModuleBuilder,
  configureController,
} from "@nest-boot/common";
import type { DynamicModule } from "@nestjs/common";

import { JwksController } from "./controllers/jwks.controller.js";
import type { JwtModuleExtras } from "./interfaces/jwt-module-extras.interface.js";
import type { JwtModuleOptions } from "./interfaces/jwt-module-options.interface.js";
import { JWKS_PATH_TOKEN } from "./jwt.constants.js";
import { resolveJwksOptions } from "./utils/resolve-jwks-options.util.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<JwtModuleOptions>()
  .setClassMethodName("forRoot")
  .setExtras<JwtModuleExtras>({ jwks: undefined }, (definition, extras) => {
    if (extras.jwks === false) {
      return definition;
    }
    const resolved = resolveJwksOptions(extras.jwks);
    const pathHost: DynamicModule = {
      global: true,
      module: class JwksPathHostModule {},
      providers: [{ provide: JWKS_PATH_TOKEN, useValue: resolved.path }],
      exports: [JWKS_PATH_TOKEN],
    };
    return {
      ...definition,
      imports: [...(definition.imports ?? []), pathHost],
      controllers: [
        ...(definition.controllers ?? []),
        configureController(JwksController, resolved),
      ],
    };
  })
  .build({});
