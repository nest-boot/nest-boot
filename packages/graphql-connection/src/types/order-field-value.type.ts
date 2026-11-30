import type { AutoPath } from "@mikro-orm/core";

/**
 * The value type for order fields (the actual field path in the entity).
 * @template T - The entity type
 */
export type OrderFieldValue<T> = Extract<AutoPath<T, string>, string>;
