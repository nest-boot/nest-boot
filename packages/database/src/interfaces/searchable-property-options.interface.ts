import type { PropertyOptions } from "@mikro-orm/core";

import type { FullTextProperties } from "../types/full-text-properties.type.js";

/** Options for a search property derived from other entity properties. */
export interface SearchablePropertyOptions<T extends object> extends Omit<
  PropertyOptions<T>,
  "type" | "index" | "onCreate" | "onUpdate"
> {
  /** Source property name or names to segment into one search string. */
  properties: FullTextProperties<T>;
}
