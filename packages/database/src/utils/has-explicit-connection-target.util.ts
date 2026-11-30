import { CONNECTION_TARGET_OPTION_KEYS } from "../database.constants.js";
import type { DatabaseModuleOptions } from "../types/database-module-options.type.js";

/**
 * Returns whether the module options specify a connection target.
 * @param options - Configuration for this operation.
 * @returns Whether the module options specify a connection target.
 */
export function hasExplicitConnectionTarget(
  options: DatabaseModuleOptions,
): boolean {
  return CONNECTION_TARGET_OPTION_KEYS.some(
    (key) => options[key] !== undefined,
  );
}
