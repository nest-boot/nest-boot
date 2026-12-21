import type { Ref } from "@mikro-orm/core";
import { Entity, Filter, Index, ManyToOne } from "@mikro-orm/decorators/legacy";
import { mixinWorkspace, WorkspaceMember } from "@nest-boot/auth";
import { HideField, ObjectType } from "@nest-boot/graphql";

import { FileStatus } from "../enums/file-status.enum.js";
import { File } from "./file.entity.js";

const kind = "workspace";

/** Workspace-owned file stored in the shared file table. */
@Filter({
  name: "activeFile",
  cond: { status: FileStatus.READY, workspace: { $ne: null } },
  default: true,
})
@Index({ properties: ["workspace", "createdAt"] })
@Entity({ discriminatorValue: kind })
@ObjectType({
  isAbstract: true,
  description:
    "A managed file owned by a workspace, with lifecycle status, reference tracking, member audit actors, and signed download URL.",
})
export class WorkspaceFile extends mixinWorkspace(File, {
  policy: false,
  property: { nullable: true, deleteRule: "set null" },
}) {
  override readonly kind = kind;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: "set null",
  })
  @HideField()
  declare createdBy: Ref<WorkspaceMember> | null;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: "set null",
  })
  @HideField()
  declare lastModifiedBy: Ref<WorkspaceMember> | null;

  @HideField()
  get workspaceId(): string | null {
    return this.workspace?.id ?? null;
  }

  @HideField()
  get createdById(): string | null {
    return this.createdBy?.id ?? null;
  }

  @HideField()
  get lastModifiedById(): string | null {
    return this.lastModifiedBy?.id ?? null;
  }
}
