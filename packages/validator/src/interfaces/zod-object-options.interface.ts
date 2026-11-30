import type { DecoratedZodObject } from "../types/decorated-zod-object.type.js";
import type { ZodUnknownKeysMode } from "../types/zod-unknown-keys-mode.type.js";

/** Configures the object schema associated with a decorated class. */
export interface ZodObjectOptions {
  /** How unknown properties are handled. Defaults to `strip`. */
  unknownKeys?: ZodUnknownKeysMode;

  /**
   * Applies object-level refinements after inherited and local fields have
   * been assembled. Mapped-type helpers do not inherit this callback because
   * their transformed shape may no longer satisfy its assumptions.
   */
  configure?: (schema: DecoratedZodObject) => DecoratedZodObject;
}
