import type { ConnectionFindOptions } from "../interfaces/connection-find-options.interface.js";

/** Scope options used to count matching entities. */
export type ConnectionCountOptions<Entity extends object> = Pick<
  ConnectionFindOptions<Entity>,
  "where" | "schema" | "filters"
> & {
  /** An optional per-entity assertion applied before returning a count. */
  assertMatch?: (entity: Entity) => void | Promise<void>;
};
