import type { AutoPath } from "@mikro-orm/core";

import type { DotToUnderscore } from "./dot-to-underscore.type.js";

/**
 * The key type for order fields.
 *
 * Converts entity field paths to uppercase with underscores.
 * For example, "createdAt" becomes "CREATED_AT", and "user.name" becomes "USER_NAME".
 * @template T - The entity type
 */
export type OrderFieldKey<T> = Uppercase<
  DotToUnderscore<Extract<AutoPath<T, string>, string>>
>;
