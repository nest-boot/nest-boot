import type { Ref } from "@mikro-orm/core";
import type { BaseEntity } from "@nest-boot/database";

/** Columns managed by the history subscriber. */
export interface HistoryRecord<T extends BaseEntity> {
  source: Ref<T>;
  changedFields: string[];
}
