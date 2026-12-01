import { z } from "zod";

import type { ZodUnknownKeysMode } from "../../types/zod-unknown-keys-mode.type.js";
import { normalizePassthroughOutput } from "./normalize-passthrough-output.util.js";

/**
 * Returns zod object schema with the requested unknown-key policy.
 * @param shape - Field schemas used to construct the object schema.
 * @param unknownKeys - Policy for properties without field decorators.
 * @returns Zod object schema with the requested unknown-key policy.
 */
export function createObjectSchema(
  shape: Record<string, z.ZodType>,
  unknownKeys: ZodUnknownKeysMode,
): z.ZodObject {
  switch (unknownKeys) {
    case "strict":
      return z.strictObject(shape);
    case "passthrough":
      return z.looseObject(shape).overwrite(normalizePassthroughOutput);
    default:
      return z.object(shape);
  }
}
