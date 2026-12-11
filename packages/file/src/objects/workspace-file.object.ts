import type { Ref } from "@mikro-orm/core";
import type { Workspace, WorkspaceMember } from "@nest-boot/auth";
import { AuthResourceScope } from "@nest-boot/auth";
import { HideField, ObjectType } from "@nest-boot/graphql";

import type { File } from "../entities/file.entity.js";
import { FileObject } from "./file.object.js";

/** Workspace-owned authorization and GraphQL view of a persisted File. */
@AuthResourceScope("workspace")
@ObjectType({
  isAbstract: true,
  description:
    "A managed file owned by a workspace, with lifecycle status, reference tracking, member audit actors, and signed download URL.",
})
export class WorkspaceFile extends FileObject {
  @HideField()
  declare workspace: Ref<Workspace>;

  @HideField()
  createdBy: Ref<WorkspaceMember> | null = null;

  @HideField()
  lastModifiedBy: Ref<WorkspaceMember> | null = null;

  constructor(file?: File) {
    super(file);
    if (file) {
      if (!file.workspace) {
        throw new Error("File has no workspace owner");
      }
      this.workspace = file.workspace;
      this.createdBy = file.createdBy ?? null;
      this.lastModifiedBy = file.lastModifiedBy ?? null;
    }
  }

  @HideField()
  get workspaceId(): string {
    return this.workspace.id;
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
