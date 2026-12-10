import type { DynamicModule } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";

import type { ConfigModuleOptions } from "../types/config-module-options.type.js";

/**
 * Loads the configured environment using Nest Boot's defaults.
 * @param options - Environment file, parsing, and validation options.
 * @throws {Error} When a root configuration factory is supplied via `load`.
 * @returns The upstream module definition for the shared ConfigService.
 */
export async function loadConfigEnvironment(
  options?: ConfigModuleOptions,
): Promise<DynamicModule> {
  if (options && "load" in options && options.load !== undefined) {
    throw new Error(
      "ConfigModule.forRoot() / forRootAsync() does not accept `load`; register configuration factories with ConfigModule.forFeature(factory) instead.",
    );
  }
  return await ConfigModule.forRoot({
    envFilePath: process.env.NODE_ENV === "testing" ? ".testing.env" : ".env",
    expandVariables: true,
    cache: true,
    ...options,
  });
}
