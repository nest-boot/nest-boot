import type { EntityCtor, Ref } from "@mikro-orm/core";
import type { BaseEntity } from "@nest-boot/database";

import type { UserFile } from "../entities/user-file.entity.js";
import type { WorkspaceFile } from "../entities/workspace-file.entity.js";

/** A business entity that references a file in the same user or workspace. */
export type FileAttachmentEntity = EntityCtor<
  BaseEntity & { file: Ref<WorkspaceFile> | Ref<UserFile> }
> & {
  readonly fileScope: "workspace" | "user";
};
