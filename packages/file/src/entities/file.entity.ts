import { type FilterQuery, type Opt, type Ref, t } from "@mikro-orm/core";
import { Entity, Enum, Property, Unique } from "@mikro-orm/decorators/legacy";
import type { User, Workspace, WorkspaceMember } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";

import { FileStatus } from "../enums/file-status.enum.js";
import type { FileMappingOptions } from "../interfaces/file-mapping-options.interface.js";

@Entity({
  policies: [
    {
      name: "file_update_active_only",
      command: "update",
      type: "restrictive",
      roles: ["authenticated"],
      using: (columns) =>
        `"${columns.status.replaceAll('"', '""')}" <> 'deleting'`,
      check: "true",
    },
    {
      name: "file_delete_worker_only",
      command: "delete",
      type: "restrictive",
      roles: ["authenticated"],
      using: "false",
    },
  ],
})
@Unique({ properties: ["storageKey"] })
export class File extends BaseEntity {
  declare id: Opt<string>;

  // eslint-disable-next-line nest-boot/database-entity-property-config-from-types -- Registered conditionally by createFileSchema when user files are enabled.
  user: Ref<User> | null = null;

  // eslint-disable-next-line nest-boot/database-entity-property-config-from-types -- Registered conditionally by createFileSchema when workspace files are enabled.
  workspace: Ref<Workspace> | null = null;

  // eslint-disable-next-line nest-boot/database-entity-property-config-from-types -- Registered conditionally by createFileSchema when workspace files are enabled.
  createdBy: Ref<WorkspaceMember> | null = null;

  // eslint-disable-next-line nest-boot/database-entity-property-config-from-types -- Registered conditionally by createFileSchema when workspace files are enabled.
  lastModifiedBy: Ref<WorkspaceMember> | null = null;

  @Property({ type: t.datetime, nullable: true })
  lastModifiedAt: Date | null = null;

  @Property({ type: t.text })
  filename!: string;

  @Property({ type: t.text, nullable: true })
  mimeType: string | null = null;

  @Property({ type: t.integer, nullable: true })
  size: number | null = null;

  @Property({ type: t.text, nullable: true })
  alt: string | null = null;

  @Property({ type: t.text, hidden: true, nullable: true })
  storageKey: string | null = null;

  /** Durable import intent. It can contain a signed URL and is never public. */
  @Property({ type: t.text, hidden: true, nullable: true })
  originalSource: string | null = null;

  @Enum({ items: () => FileStatus, default: FileStatus.PENDING })
  status!: FileStatus;

  @Property({ type: t.boolean, persist: false })
  isUsed: Opt<boolean> = false;

  static purgeCriteria(
    cutoff: Date,
    { user = true, workspace = true }: FileMappingOptions = {},
  ): FilterQuery<File> {
    const orphaned: FilterQuery<File> = {
      ...(user ? { user: null } : {}),
      ...(workspace ? { workspace: null } : {}),
    };
    return {
      $or: [
        ...(user || workspace ? [orphaned] : []),
        { status: FileStatus.DELETING },
        {
          status: FileStatus.PENDING,
          originalSource: null,
          createdAt: { $lt: cutoff },
        },
      ],
    };
  }

  declare createdAt: Opt<Date>;

  declare updatedAt: Opt<Date>;
}
