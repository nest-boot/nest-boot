import { Mastra } from "@mastra/core/mastra";
import { GuardAuthorize } from "@nest-boot/auth";
import type { ConfigureControllerOptions } from "@nest-boot/common";

import type { MastraModuleExtras } from "../interfaces/mastra-module-extras.interface.js";
import { UNSUPPORTED_SERVER_KEYS } from "../mastra.constants.js";
import { normalizeMastraServerOptions } from "./normalize-mastra-server-options.util.js";

/**
 * Resolves route path and class decorators for the configured `MastraController`.
 * Defaults to `@GuardAuthorize("manage", Mastra)`, enforcing `manage` on `Mastra`
 * or replaceable via `server.decorators` in apps using custom NestJS guards without `AuthModule`.
 * @param server - Raw `server` module option.
 * @returns Validated controller configuration, or `undefined` when headless.
 * @throws {Error} When server options or class decorators are invalid.
 */
export function resolveMastraControllerOptions(
  server?: MastraModuleExtras["server"],
): Required<ConfigureControllerOptions> | undefined {
  const { enabled, serverOptions } = normalizeMastraServerOptions(server);
  if (!enabled) {
    return undefined;
  }
  if (server && typeof server === "object") {
    const rawServer = server as Record<string, unknown>;
    for (const key of UNSUPPORTED_SERVER_KEYS) {
      if (rawServer[key] !== undefined) {
        throw new Error(
          `MastraModule does not support server.${key}. Configure HTTP server, CORS, authentication, and custom routes through NestJS instead.`,
        );
      }
    }
  }

  const decorators =
    typeof server === "object" && server.decorators !== undefined
      ? server.decorators
      : [GuardAuthorize("manage", Mastra)];

  if (
    !Array.isArray(decorators) ||
    decorators.some((decorator) => typeof decorator !== "function")
  ) {
    throw new Error(
      "Mastra server.decorators must be an array of class decorators",
    );
  }

  return {
    path: serverOptions.prefix,
    decorators,
  };
}
