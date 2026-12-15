import { AuthModule } from "@nest-boot/auth";
import {
  ConfigurableModuleBuilder,
  createDynamicController,
} from "@nest-boot/common";
import { Controller, VERSION_NEUTRAL } from "@nestjs/common";

import { MastraMcpController } from "./controllers/mastra-mcp.controller.js";
import type { MastraMcpModuleExtrasOptions } from "./interfaces/mastra-mcp-module-extras-options.interface.js";
import type { MastraMcpModuleOptions } from "./interfaces/mastra-mcp-module-options.interface.js";

export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
  new ConfigurableModuleBuilder<MastraMcpModuleOptions>()
    .setClassMethodName("forRoot")
    .setExtras<MastraMcpModuleExtrasOptions>(
      { path: undefined, decorators: undefined },
      (definition, { path = "/mcp", decorators = [] }) => ({
        ...definition,
        imports: [
          ...(definition.imports ?? []),
          AuthModule.forFeature({
            oauthProvider: {
              resources: [path.startsWith("/") ? path : "/" + path],
            },
          }),
        ],
        controllers: [
          ...(definition.controllers ?? []),
          createDynamicController(MastraMcpController, [
            ...decorators,
            Controller({ path, version: VERSION_NEUTRAL }),
          ]),
        ],
      }),
    )
    .build();
