import { FilterQuery } from "@mikro-orm/core";

/** Search and filter inputs shared by a connection and its count. */
export interface CountArgsInterface<Entity extends object> {
  /** Search expression parsed with the connection's searchable fields. */
  query?: string | null;
  /** Structured filter applied to the results. */
  filter?: FilterQuery<Entity> | null;
}
