import type { Type } from "@nestjs/common";
import { MODULE_METADATA } from "@nestjs/common/constants.js";

import { INITIAL_CORE_METADATA } from "../database.constants.js";

/**
 * Restores the core module's initial `providers` and `exports` metadata on shutdown.
 * @param coreModule - Singleton core module class (`DatabaseCoreModule`).
 */
export function resetDriverProviders(coreModule: Type): void {
  const initial = INITIAL_CORE_METADATA.get(coreModule);
  if (!initial) {
    return;
  }
  Reflect.defineMetadata(
    MODULE_METADATA.PROVIDERS,
    [...initial.providers],
    coreModule,
  );
  Reflect.defineMetadata(
    MODULE_METADATA.EXPORTS,
    [...initial.exports],
    coreModule,
  );
}
