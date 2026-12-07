import type { Config as MastraConfig } from "@mastra/core/mastra";
import type { ConfigService } from "@nest-boot/config";
import { omit } from "lodash-es";

import type { MastraModuleOptions } from "../types/mastra-module-options.type.js";
import { createDefaultMastraObservability } from "./create-default-mastra-observability.util.js";
import { createDefaultMastraStorage } from "./create-default-mastra-storage.util.js";

/**
 * Extracts `@mastra/core` constructor config from already-validated `MastraModuleOptions`
 * and instantiates default storage and observability when omitted.
 * @param options - Validated Mastra module options
 * @param configService - Nest Boot ConfigService instance
 * @returns Core `Mastra` constructor config
 */
export function extractMastraCoreConfig(
  options: MastraModuleOptions,
  configService: ConfigService,
): MastraConfig {
  const mastraConfig = omit(options, ["server", "studio"]);
  const storage =
    mastraConfig.storage ?? createDefaultMastraStorage(configService);
  const observability =
    mastraConfig.observability ?? createDefaultMastraObservability();

  return {
    ...mastraConfig,
    ...(storage ? { storage } : {}),
    observability,
  };
}
