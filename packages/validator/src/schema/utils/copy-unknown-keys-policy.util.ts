import type { ZodClass } from "../../interfaces/zod-class.interface.js";
import type { ZodObjectOptions } from "../../interfaces/zod-object-options.interface.js";
import { getZodObjectOptions } from "./get-zod-object-options.util.js";
import { registerZodObject } from "./register-zod-object.util.js";

/**
 * Copies unknown-key policies from source DTOs to the mapped class.
 * @param sources - Source classes whose unknown-key policies are copied.
 * @param target - Object that receives the configuration.
 */
export function copyUnknownKeysPolicy(
  sources: ZodClass[],
  target: ZodClass,
): void {
  const options = sources.flatMap(getZodObjectOptions);
  const unknownKeys = options.reduce<ZodObjectOptions["unknownKeys"]>(
    (mode, current) => current.unknownKeys ?? mode,
    undefined,
  );

  // Register even an empty policy so mapped DTOs without fields still produce
  // an empty object schema instead of being treated as undecorated classes.
  registerZodObject(target, { unknownKeys });
}
