import type { Config as MastraConfig } from "@mastra/core/mastra";
import { omit } from "lodash-es";

import { UNSUPPORTED_SERVER_KEYS } from "../mastra.constants.js";
import type { MastraModuleOptions } from "../types/mastra-module-options.type.js";
import { createDefaultMastraObservability } from "./create-default-mastra-observability.util.js";
import { createDefaultMastraStorage } from "./create-default-mastra-storage.util.js";
import { normalizeMastraServerOptions } from "./normalize-mastra-server-options.util.js";
import { normalizeMastraStudioOptions } from "./normalize-mastra-studio-options.util.js";
import { resolveMastraControllerOptions } from "./resolve-mastra-controller-options.util.js";

/**
 * Extracts `@mastra/core` constructor config from combined `MastraModuleOptions`
 * and applies built-in PostgreSQL `storage` and `observability` defaults when omitted.
 * @param options - Combined Mastra module options
 * @returns Core `Mastra` constructor config
 */
export function extractMastraCoreConfig(
  options: MastraModuleOptions,
): MastraConfig {
  const { enabled: serverEnabled } = normalizeMastraServerOptions(
    options.server,
  );
  normalizeMastraStudioOptions(options.studio, serverEnabled);
  resolveMastraControllerOptions(options.server);

  if (options.server && typeof options.server === "object") {
    const rawServer = options.server as Record<string, unknown>;
    for (const key of UNSUPPORTED_SERVER_KEYS) {
      if (rawServer[key] !== undefined) {
        throw new Error(
          `MastraModule does not support server.${key}. Configure HTTP server, CORS, authentication, and custom routes through NestJS instead.`,
        );
      }
    }
  }
  const mastraConfig = omit(options, ["server", "studio"]);

  const storage = mastraConfig.storage ?? createDefaultMastraStorage();
  const observability =
    mastraConfig.observability ?? createDefaultMastraObservability();

  return {
    ...mastraConfig,
    ...(storage ? { storage } : {}),
    observability,
  };
}
