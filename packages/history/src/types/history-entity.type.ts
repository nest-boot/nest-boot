import type { BaseEntity } from "@nest-boot/database";

import type { HistoryRecord } from "../interfaces/history-record.interface.js";
import type { HistoryKey } from "./history-key.type.js";

/** The source fields selected for a snapshot, plus its own identity and timestamps. */
export type HistoryEntity<
  T extends BaseEntity,
  K extends HistoryKey<T> = HistoryKey<T>,
> = BaseEntity & Readonly<HistoryRecord<T> & Pick<T, K>>;
