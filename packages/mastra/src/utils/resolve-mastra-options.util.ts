import { UNSUPPORTED_SERVER_KEYS } from "../mastra.constants.js";
import type { MastraModuleOptions } from "../types/mastra-module-options.type.js";
import { normalizeMastraServerOptions } from "./normalize-mastra-server-options.util.js";
import { normalizeMastraStudioOptions } from "./normalize-mastra-studio-options.util.js";
import { resolveMastraControllerOptions } from "./resolve-mastra-controller-options.util.js";

/**
 * Validates combined `MastraModuleOptions` without instantiating runtime stores
 * or observability exporters.
 * @param options - Explicit Mastra module options, if provided
 * @returns Validated Mastra module options
 */
export function resolveMastraOptions(
  options?: MastraModuleOptions,
): MastraModuleOptions {
  const rawOptions = options ?? {};
  const { enabled: serverEnabled } = normalizeMastraServerOptions(
    rawOptions.server,
  );
  normalizeMastraStudioOptions(rawOptions.studio, serverEnabled);
  resolveMastraControllerOptions(rawOptions.server);

  if (rawOptions.server && typeof rawOptions.server === "object") {
    const rawServer = rawOptions.server as Record<string, unknown>;
    for (const key of UNSUPPORTED_SERVER_KEYS) {
      if (rawServer[key] !== undefined) {
        throw new Error(
          `MastraModule does not support server.${key}. Configure HTTP server, CORS, authentication, and custom routes through NestJS instead.`,
        );
      }
    }
  }

  return { ...rawOptions };
}
