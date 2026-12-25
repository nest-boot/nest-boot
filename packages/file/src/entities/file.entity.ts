import {
  type FilterQuery,
  type Opt,
  type OptionalProps,
  type Ref,
  t,
} from "@mikro-orm/core";
import { Entity, Enum, Property, Unique } from "@mikro-orm/decorators/legacy";
import type { User, Workspace, WorkspaceMember } from "@nest-boot/auth";
import { BaseEntity, SearchableProperty } from "@nest-boot/database";
import { Field, HideField, ID, Int, ObjectType } from "@nest-boot/graphql";

import { FileStatus } from "../enums/file-status.enum.js";
import type { FileMappingOptions } from "../interfaces/file-mapping-options.interface.js";

@ObjectType({ isAbstract: true })
@Entity({
  abstract: true,
  discriminator: "kind",
  policies: [
    {
      name: "file_update_active_only",
      command: "update",
      type: "restrictive",
      roles: ["authenticated"],
      using: (columns) =>
        `"${columns.status.replaceAll('"', '""')}" <> '${FileStatus.DELETING}'`,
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
export abstract class File extends BaseEntity {
  // Keep kind a plain literal for narrowing while making it optional in em.create().
  // eslint-disable-next-line nest-boot/database-entity-property-config-from-types, nest-boot/graphql-field-config-from-types -- Type-only MikroORM marker.
  declare [OptionalProps]?: "kind";

  @Enum({ type: t.string })
  @HideField()
  declare readonly kind: "user" | "workspace";

  @Field(() => ID, {
    description: "The file's unique identifier.",
  })
  declare id: Opt<string>;

  // eslint-disable-next-line nest-boot/database-entity-property-config-from-types -- The STI subtype maps this relation when its scope is enabled.
  @HideField()
  user: Ref<User> | null = null;

  // eslint-disable-next-line nest-boot/database-entity-property-config-from-types -- The STI subtype maps this relation when its scope is enabled.
  @HideField()
  workspace: Ref<Workspace> | null = null;

  // eslint-disable-next-line nest-boot/database-entity-property-config-from-types -- The STI subtype maps this relation when its scope is enabled.
  @HideField()
  createdBy: Ref<WorkspaceMember> | null = null;

  // eslint-disable-next-line nest-boot/database-entity-property-config-from-types -- The STI subtype maps this relation when its scope is enabled.
  @HideField()
  lastModifiedBy: Ref<WorkspaceMember> | null = null;

  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description:
      "When the file metadata was last modified, in UTC. Null if never modified after creation.",
  })
  lastModifiedAt: Date | null = null;

  @Property({ type: t.text })
  @Field(() => String, {
    description: "Original or updated display file name including extension.",
  })
  filename!: string;

  @SearchableProperty({ properties: ["filename"], nullable: true })
  @HideField()
  searchableText: string | null = null;

  @Property({ type: t.text, nullable: true })
  @Field(() => String, {
    nullable: true,
    description:
      "Detected MIME media type of the stored file (such as `image/png`). Null until ingestion finishes.",
  })
  mimeType: string | null = null;

  @Property({ type: t.integer, nullable: true })
  @Field(() => Int, {
    nullable: true,
    description:
      "Size of the stored file in bytes. Null until ingestion finishes.",
  })
  size: number | null = null;

  @Property({ type: t.text, nullable: true })
  @Field(() => String, {
    nullable: true,
    description:
      "Optional alternative text describing the file for accessibility. Null if unset.",
  })
  alt: string | null = null;

  @Property({ type: t.text, hidden: true, nullable: true })
  @HideField()
  storageKey: string | null = null;

  /** Durable import intent. It can contain a signed URL and is never public. */
  @Property({ type: t.text, hidden: true, nullable: true })
  @HideField()
  originalSource: string | null = null;

  @Enum({ items: () => FileStatus, default: FileStatus.PENDING })
  @Field(() => FileStatus, {
    description: "Current ingestion or deletion lifecycle status of the file.",
  })
  status!: FileStatus;

  @Property({ type: t.boolean, persist: false, lazy: true, nullable: true })
  @HideField()
  declare used?: boolean;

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

  @Field(() => Date, {
    description: "When the file record was created, in UTC.",
  })
  declare createdAt: Opt<Date>;

  @Field(() => Date, {
    description: "When the file record was last updated, in UTC.",
  })
  declare updatedAt: Opt<Date>;
}
