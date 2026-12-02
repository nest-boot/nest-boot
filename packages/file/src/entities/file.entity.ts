import { type FilterQuery, t } from "@mikro-orm/core";
import {
  Entity,
  Enum,
  Filter,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

import { FileStatus } from "../enums/file-status.enum.js";

@Entity({ abstract: true })
@Filter({
  name: "activeFile",
  cond: { status: FileStatus.READY },
  default: true,
})
@Unique({ properties: ["storageKey"] })
export class File extends BaseEntity {
  @Property({ type: t.text })
  filename!: string;

  @Property({ type: t.text })
  mimeType!: string;

  @Property({ type: t.integer })
  size!: number;

  @Property({ type: t.text, nullable: true })
  alt: string | null = null;

  @Property({ type: t.text, hidden: true })
  storageKey!: string;

  @Enum({ items: () => FileStatus, default: FileStatus.PENDING })
  status!: FileStatus;

  /**
   * Selects pending uploads abandoned before the cutoff and files queued for deletion.
   * @param cutoff - Oldest pending upload time to retain.
   * @returns Criteria the retention worker rechecks before deleting the object.
   */
  static purgeCriteria(cutoff: Date): FilterQuery<File> {
    return {
      $or: [
        { status: FileStatus.DELETING },
        { status: FileStatus.PENDING, createdAt: { $lt: cutoff } },
      ],
    };
  }
}
