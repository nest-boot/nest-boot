import { Mastra } from "@mastra/core/mastra";
import { PreAuthorize } from "@nest-boot/auth";
import type { DynamicControllerOptions } from "@nest-boot/common";

import type { MastraModuleOptions } from "../types/mastra-module-options.type.js";
import { normalizeMastraServerOptions } from "./normalize-mastra-server-options.util.js";

/**
 * Resolves route path and class decorators for the dynamic `MastraController`.
 * Defaults to `@PreAuthorize("manage", Mastra)`, enforced directly on controller handlers
 * or replaceable via `server.decorators` in apps using custom NestJS guards without `AuthModule`.
 * @param server - Raw `server` module option.
 * @returns Validated dynamic controller options with `[PreAuthorize("manage", Mastra)]` default.
 */
export function resolveMastraControllerOptions(
  server?: MastraModuleOptions["server"],
): Required<DynamicControllerOptions> {
  const { enabled, serverOptions } = normalizeMastraServerOptions(server);
  const decorators =
    typeof server === "object" && server?.decorators !== undefined
      ? server.decorators
      : [PreAuthorize("manage", Mastra)];

  if (
    !Array.isArray(decorators) ||
    decorators.some((decorator) => typeof decorator !== "function")
  ) {
    throw new Error(
      "Mastra server.decorators must be an array of class decorators",
    );
  }

  return {
    enabled,
    path: serverOptions.prefix,
    decorators,
  };
}
