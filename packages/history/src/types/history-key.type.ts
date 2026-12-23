import type { Collection, EntityKey, Hidden } from "@mikro-orm/core";
import type { BaseEntity } from "@nest-boot/database";

import type { HistoryRecord } from "../interfaces/history-record.interface.js";

/** Candidate properties for snapshots. ORM metadata further restricts persisted fields. */
export type HistoryKey<T extends BaseEntity> = Exclude<
  {
    // Comparing keys avoids resolving the snapshot type inside its own collection.
    [K in EntityKey<T>]: keyof Collection<object> extends keyof NonNullable<
      T[K]
    >
      ? never
      : keyof Hidden extends keyof NonNullable<T[K]>
        ? never
        : K;
  }[EntityKey<T>],
  keyof BaseEntity | keyof HistoryRecord<T> | "actor"
>;
