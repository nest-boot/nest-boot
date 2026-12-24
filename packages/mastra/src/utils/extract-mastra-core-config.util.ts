import type { Config as MastraConfig } from "@mastra/core/mastra";
import type { ConfigService } from "@nest-boot/config";
import { omit } from "lodash-es";
import { v7 as uuidv7 } from "uuid";

import type { MastraModuleOptions } from "../types/mastra-module-options.type.js";
import { createDefaultMastraObservability } from "./create-default-mastra-observability.util.js";
import { createDefaultMastraStorage } from "./create-default-mastra-storage.util.js";

/**
 * Extracts `@mastra/core` constructor config from runtime module options
 * and instantiates default storage, observability, and UUIDv7 `idGenerator` when omitted.
 * @param options - Mastra runtime options
 * @param configService - Nest Boot ConfigService instance
 * @returns Core `Mastra` constructor config
 */
export async function extractMastraCoreConfig(
  options: MastraModuleOptions,
  configService: ConfigService,
): Promise<MastraConfig> {
  const mastraConfig = omit(options, ["server", "studio"]);
  const idGenerator = mastraConfig.idGenerator ?? (() => uuidv7());
  const storage =
    mastraConfig.storage ?? (await createDefaultMastraStorage(configService));
  const observability =
    mastraConfig.observability ?? createDefaultMastraObservability();

  return {
    ...mastraConfig,
    idGenerator,
    ...(storage ? { storage } : {}),
    observability,
  };
}
