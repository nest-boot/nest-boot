import type { EntityPrimaryKey } from "./entity-primary-key.interface.js";

/** Configuration shared by feature modules that own database entities. */
export interface EntityPrimaryKeyOptions {
  /** Application-generated key for this module's entities. Defaults to UUIDv7. */
  primaryKey?: EntityPrimaryKey;
}
