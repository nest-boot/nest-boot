import {
  ConfigurableModuleBuilder,
  configureController,
} from "@nest-boot/common";
import type { DynamicModule } from "@nestjs/common";
import { RouterModule } from "@nestjs/core";

import { JwksController } from "./controllers/jwks.controller.js";
import type { JwksOptions } from "./interfaces/jwks-options.interface.js";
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
  .setExtras<JwksOptions>(
    { path: undefined, decorators: undefined },
    (definition, extras) => {
      const { path, decorators } = resolveJwksOptions(extras);
      const pathHost: DynamicModule = {
        global: true,
        module: class JwksPathHostModule {},
        providers: [{ provide: JWKS_PATH_TOKEN, useValue: path }],
        exports: [JWKS_PATH_TOKEN],
      };
      return {
        ...definition,
        imports: [
          ...(definition.imports ?? []),
          pathHost,
          RouterModule.register([{ path, module: definition.module }]),
        ],
        controllers: [
          ...(definition.controllers ?? []),
          configureController(JwksController, { decorators }),
        ],
      };
    },
  )
  .build({});
