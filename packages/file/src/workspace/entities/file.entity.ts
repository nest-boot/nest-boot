import { type FilterQuery, type Opt, type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  Filter,
  Index,
  ManyToOne,
  Property,
} from "@mikro-orm/decorators/legacy";
import { mixinWorkspace, WorkspaceMember } from "@nest-boot/auth";
import { Field, ID, Int, ObjectType } from "@nest-boot/graphql";

import { File as BaseFile } from "../../entities/file.entity.js";
import { FileStatus } from "../../enums/file-status.enum.js";

@ObjectType()
@Entity({
  abstract: true,
  triggers: [
    {
      name: "set_last_modified_by",
      timing: "before",
      events: ["insert", "update"],
      body: (columns) => {
        const lastModifiedAt = columns.lastModifiedAt.replaceAll('"', '""');
        const lastModifiedBy = columns.lastModifiedBy.replaceAll('"', '""');
        return `if new."${lastModifiedAt}" is not null and (tg_op = 'INSERT' or new."${lastModifiedAt}" is distinct from old."${lastModifiedAt}") and (tg_op = 'INSERT' and new."${lastModifiedBy}" is null or tg_op = 'UPDATE' and new."${lastModifiedBy}" is not distinct from old."${lastModifiedBy}") then new."${lastModifiedBy}" := coalesce(nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid, new."${lastModifiedBy}"); end if; return new;`;
      },
    },
  ],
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
@Filter({
  name: "activeFile",
  cond: { workspace: { $ne: null }, status: FileStatus.READY },
  default: true,
})
@Index({
  properties: ["id"],
  where: { $or: [{ workspace: null }, { status: { $ne: FileStatus.READY } }] },
})
@Index({ properties: ["workspace", "createdAt"] })
export class File extends mixinWorkspace(BaseFile, {
  property: { nullable: true, deleteRule: "set null" },
}) {
  @Field(() => ID)
  declare id: Opt<string>;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    defaultRaw:
      "(NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid",
    nullable: true,
    deleteRule: "set null",
  })
  createdBy: Ref<WorkspaceMember> | null = null;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: "set null",
  })
  lastModifiedBy: Ref<WorkspaceMember> | null = null;

  @Field(() => Date, { nullable: true })
  @Property({ type: t.datetime, nullable: true })
  lastModifiedAt: Date | null = null;

  @Field(() => String)
  declare filename: string;

  @Field(() => String)
  declare mimeType: string;

  @Field(() => Int)
  declare size: number;

  @Field(() => String, { nullable: true })
  declare alt: string | null;

  @Field(() => Boolean)
  @Property({ type: t.boolean, persist: false })
  isUsed: Opt<boolean> = false;

  static purgeCriteria(cutoff: Date): FilterQuery<File> {
    return {
      $or: [
        { workspace: null },
        BaseFile.purgeCriteria(cutoff) as FilterQuery<File>,
      ],
    };
  }

  @Field(() => Date)
  declare createdAt: Opt<Date>;

  @Field(() => Date)
  declare updatedAt: Opt<Date>;
}
