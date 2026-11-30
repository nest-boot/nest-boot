import type { ZodObject } from "zod";

import type { ZodDtoShape } from "./zod-dto-shape.type.js";

/**
 * A decorated DTO schema, statically modeled by its data properties.
 *
 * Its runtime shape contains only properties registered with
 * {@link ZodField}.
 */
export type DecoratedZodObject<T extends object = Record<string, unknown>> =
  ZodObject<ZodDtoShape<T>>;
