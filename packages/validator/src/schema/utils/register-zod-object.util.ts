import type { ZodClass } from "../../interfaces/zod-class.interface.js";
import type { ZodObjectOptions } from "../../interfaces/zod-object-options.interface.js";
import {
  metadataRevision,
  optionsByClass,
} from "../constants/metadata.constants.js";

/**
 * Stores object-level schema options and advances the metadata version.
 * @param target - Object that receives the configuration.
 * @param options - Configuration for this operation.
 */
export function registerZodObject(
  target: ZodClass,
  options: ZodObjectOptions,
): void {
  optionsByClass.set(target, Object.freeze({ ...options }));
  metadataRevision.version += 1;
}
