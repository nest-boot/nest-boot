import { Entity, Index } from "@mikro-orm/decorators/legacy";
import { mixinWorkspace } from "@nest-boot/auth";

import { FileReference as BaseFileReference } from "../../entities/file-reference.entity.js";
import type { WorkspaceFileOwner } from "../interfaces/workspace-file-owner.interface.js";

@Entity({ abstract: true })
@Index({ properties: ["workspace", "file"] })
export class FileReference extends mixinWorkspace(BaseFileReference) {
  override setOwner(owner: WorkspaceFileOwner): void {
    super.setOwner(owner);
    this.workspace = owner.workspace;
  }
}
