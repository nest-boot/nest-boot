import type { Options } from "@mikro-orm/core";

/** Entities and an optional mapping step that needs the discovered table and column names. */
export interface DatabaseEntityMapping {
  entities: NonNullable<Options["entities"]>;
  discovery?: Pick<NonNullable<Options["discovery"]>, "afterDiscovered">;
}
