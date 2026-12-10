import type { MastraModuleExtras } from "../interfaces/mastra-module-extras.interface.js";
import type { MastraServerOptions } from "../interfaces/mastra-server-options.interface.js";
import { DEFAULT_MASTRA_SERVER_PREFIX } from "../mastra.constants.js";
import type { MastraServerModuleOptions } from "../types/mastra-server-module-options.type.js";
import { isPlainObject } from "./is-plain-object.util.js";
import { resolveMastraServerPrefix } from "./resolve-mastra-server-prefix.util.js";

/**
 * Normalizes the `server` option into an enabled flag and `@mastra/nestjs` server options.
 * @param server - Raw `server` module option.
 * @returns Normalized server enabled flag and server options with normalized `prefix`.
 * @throws {Error} When `server` is not a boolean or options object.
 */
export function normalizeMastraServerOptions(
  server?: MastraModuleExtras["server"],
): {
  enabled: boolean;
  serverOptions: MastraServerModuleOptions & { prefix: string };
} {
  if (server === undefined || server === false) {
    return {
      enabled: false,
      serverOptions: {
        prefix: DEFAULT_MASTRA_SERVER_PREFIX,
      },
    };
  }

  if (server !== true && !isPlainObject(server)) {
    throw new Error(
      "Mastra server option must be a boolean or an options object",
    );
  }

  const config: MastraServerOptions = server === true ? {} : server;
  const { prefix } = config;
  const rest = { ...config };
  delete rest.prefix;
  delete rest.decorators;

  return {
    enabled: true,
    serverOptions: {
      ...rest,
      prefix: resolveMastraServerPrefix(prefix),
    },
  };
}
