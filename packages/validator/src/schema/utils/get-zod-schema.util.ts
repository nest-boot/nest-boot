import { z } from "zod";

import type { ZodClass } from "../../interfaces/zod-class.interface.js";
import type { DecoratedZodObject } from "../../types/decorated-zod-object.type.js";
import type { ZodUnknownKeysMode } from "../../types/zod-unknown-keys-mode.type.js";
import { createObjectSchema } from "./create-object-schema.util.js";
import { getZodFields } from "./get-zod-fields.util.js";
import { getZodMetadataVersion } from "./get-zod-metadata-version.util.js";
import { getZodObjectOptions } from "./get-zod-object-options.util.js";

interface CachedSchema {
  schema: z.ZodObject | undefined;
  version: number;
}

const schemaCache = new WeakMap<ZodClass, CachedSchema>();

/**
 * Gets the cached Zod object schema assembled from a class's decorators.
 *
 * Parent fields are inherited and can be overridden by a child decorator.
 * Returns `undefined` when neither the class nor its ancestors contain Zod
 * metadata.
 * @param target - The decorated class constructor
 * @returns The assembled object schema, or `undefined` for an unregistered class
 */
export function getZodSchema<T extends object>(
  target: ZodClass<T>,
): DecoratedZodObject<T> | undefined {
  const version = getZodMetadataVersion();
  const cached = schemaCache.get(target);

  if (cached?.version === version) {
    return cached.schema as DecoratedZodObject<T> | undefined;
  }

  const fields = getZodFields(target);
  const options = getZodObjectOptions(target);

  if (fields.size === 0 && options.length === 0) {
    schemaCache.set(target, { schema: undefined, version });
    return undefined;
  }

  const shape = Object.create(null) as Record<string, z.ZodType>;

  for (const [propertyName, definition] of fields) {
    shape[propertyName] =
      typeof definition === "function"
        ? z.lazy(() => definition(z))
        : definition;
  }

  const unknownKeys =
    options.reduce<ZodUnknownKeysMode | undefined>(
      (mode, current) => current.unknownKeys ?? mode,
      undefined,
    ) ?? "strip";

  let schema = createObjectSchema(shape, unknownKeys);

  for (const current of options) {
    schema = current.configure?.(schema) ?? schema;
  }

  schemaCache.set(target, { schema, version });
  return schema as DecoratedZodObject<T>;
}
