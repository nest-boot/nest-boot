import { type Ref, t, wrap } from "@mikro-orm/core";
import {
  Entity,
  Index,
  ManyToOne,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { mixinWorkspace } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";

import type { FileReferenceOwner } from "../../interfaces/file-reference-owner.interface.js";
import { File } from "./file.entity.js";

@Entity()
@Index({ properties: ["workspace", "file"] })
@Unique({ properties: ["ownerType", "ownerId", "file"] })
export class FileReference extends mixinWorkspace(BaseEntity) {
  @Property({ type: t.text })
  ownerType!: string;

  @Property({ type: t.uuid })
  ownerId!: string;

  @ManyToOne(() => File, { ref: true, deleteRule: "cascade" })
  file!: Ref<File>;

  /**
   * Assigns the polymorphic owner when inserting a new reference.
   * @param owner - Entity that contains the file reference.
   */
  setOwner(owner: FileReferenceOwner): void {
    this.workspace = owner.workspace;
    this.ownerId = owner.id;
    this.ownerType = wrap(owner, true).__meta.tableName;
  }
}
