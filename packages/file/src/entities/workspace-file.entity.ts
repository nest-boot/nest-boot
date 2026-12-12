import { Entity } from "@mikro-orm/decorators/legacy";
import { AuthResourceScope } from "@nest-boot/auth";
import { HideField, ObjectType } from "@nest-boot/graphql";

import { File } from "./file.entity.js";

/** Workspace-owned file stored in the shared file table. */
@AuthResourceScope("workspace")
@Entity({ discriminatorValue: "workspace" })
@ObjectType({
  isAbstract: true,
  description:
    "A managed file owned by a workspace, with lifecycle status, reference tracking, member audit actors, and signed download URL.",
})
export class WorkspaceFile extends File {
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
