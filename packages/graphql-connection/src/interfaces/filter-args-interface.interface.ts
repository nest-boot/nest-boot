import { ObjectQuery } from "@mikro-orm/core";

/** Search and filter inputs shared by lists, counts and bulk mutations. */
export interface FilterArgsInterface<Entity extends object> {
  /** Search expression parsed with the connection's searchable fields. */
  query?: string | null;
  /** Structured filter applied to the results. */
  filter?: ObjectQuery<Entity> | null;
}
