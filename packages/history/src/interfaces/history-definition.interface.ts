import type { EntityCtor } from "@mikro-orm/core";
import type { BaseEntity } from "@nest-boot/database";

/** Snapshot mapping stored on the abstract history class. */
export interface HistoryDefinition {
  source: EntityCtor<BaseEntity>;
  fields: string[];
  tenant?: string;
}
