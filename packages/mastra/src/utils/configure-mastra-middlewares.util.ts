import { BodyLimitMiddleware, JsonBodyMiddleware } from "@mastra/nestjs";
import {
  type MiddlewareConsumer,
  RequestMethod,
  type Type,
} from "@nestjs/common";

import { MastraController } from "../controllers/mastra.controller.js";
import { MastraStudioMiddleware } from "../mastra-studio.middleware.js";
import type { ResolvedMastraModuleOptions } from "../types/resolved-mastra-module-options.type.js";
import { normalizeMastraServerOptions } from "./normalize-mastra-server-options.util.js";
import { normalizeMastraStudioOptions } from "./normalize-mastra-studio-options.util.js";
import { resolveMastraStudioBasePath } from "./resolve-mastra-studio-base-path.util.js";

/**
 * Registers Mastra Studio and server body-parsing middlewares according to resolved options.
 * @param consumer - NestJS middleware consumer.
 * @param options - Resolved Mastra module options.
 * @param controllerType - Configured `MastraController` subclass registered on the module, if any.
 */
export function configureMastraMiddlewares(
  consumer: MiddlewareConsumer,
  options: ResolvedMastraModuleOptions,
  controllerType?: Type<MastraController>,
): void {
  const { enabled: serverEnabled, serverOptions } =
    normalizeMastraServerOptions(options.server);
  const studioOptions = normalizeMastraStudioOptions(
    options.studio,
    serverEnabled,
  );

  if (studioOptions.enabled) {
    const studioBasePath = resolveMastraStudioBasePath(serverOptions.prefix);
    consumer.apply(MastraStudioMiddleware).forRoutes(
      {
        path: studioBasePath,
        method: RequestMethod.GET,
      },
      {
        path: `${studioBasePath}/{*path}`,
        method: RequestMethod.GET,
      },
    );
  }

  if (controllerType && serverEnabled) {
    consumer
      .apply(BodyLimitMiddleware, JsonBodyMiddleware)
      .forRoutes(controllerType);
  }
}
