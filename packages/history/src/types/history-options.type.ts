import type { BaseEntity } from "@nest-boot/database";

import type { HistoryKey } from "./history-key.type.js";

/** Optional selection of fields to snapshot. */
export type HistoryOptions<T extends BaseEntity> =
  | { include: readonly HistoryKey<T>[]; exclude?: never }
  | { include?: never; exclude?: readonly HistoryKey<T>[] };
