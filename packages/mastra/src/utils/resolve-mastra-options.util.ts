import type { MastraModuleExtras } from "../interfaces/mastra-module-extras.interface.js";
import { UNSUPPORTED_SERVER_KEYS } from "../mastra.constants.js";
import type { MastraModuleOptions } from "../types/mastra-module-options.type.js";
import type { ResolvedMastraModuleOptions } from "../types/resolved-mastra-module-options.type.js";
import { normalizeMastraServerOptions } from "./normalize-mastra-server-options.util.js";
import { normalizeMastraStudioOptions } from "./normalize-mastra-studio-options.util.js";

/**
 * Validates combined Mastra runtime and server/Studio options without instantiating
 * runtime stores or observability exporters.
 * @param options - Explicit Mastra runtime options, if provided.
 * @param extras - Synchronous server and Studio options, if provided.
 * @returns Validated combined Mastra module options.
 * @throws {Error} When unsupported `server` keys or invalid options are passed.
 */
export function resolveMastraOptions(
  options?: MastraModuleOptions,
  extras?: MastraModuleExtras,
): ResolvedMastraModuleOptions {
  const combined: ResolvedMastraModuleOptions = {
    ...(options ?? {}),
    ...(extras ?? {}),
  };
  const { enabled: serverEnabled } = normalizeMastraServerOptions(
    combined.server,
  );
  normalizeMastraStudioOptions(combined.studio, serverEnabled);

  if (combined.server && typeof combined.server === "object") {
    const rawServer = combined.server as Record<string, unknown>;
    for (const key of UNSUPPORTED_SERVER_KEYS) {
      if (rawServer[key] !== undefined) {
        throw new Error(
          `MastraModule does not support server.${key}. Configure HTTP server, CORS, authentication, and custom routes through NestJS instead.`,
        );
      }
    }
  }

  return combined;
}
