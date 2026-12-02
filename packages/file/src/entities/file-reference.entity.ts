import { type Ref, t, wrap } from "@mikro-orm/core";
import {
  Entity,
  ManyToOne,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

import type { FileReferenceOwner } from "../interfaces/file-reference-owner.interface.js";
import { File } from "./file.entity.js";

@Entity({ abstract: true })
@Unique({ properties: ["ownerType", "ownerId", "file"] })
export class FileReference extends BaseEntity {
  @Property({ type: t.text })
  ownerType!: string;

  @Property({ type: t.uuid })
  ownerId!: string;

  /** The schema maps this relation to the registered file class. */
  @ManyToOne(() => File, { ref: true, deleteRule: "cascade" })
  file!: Ref<File>;

  /**
   * Assigns the polymorphic owner when inserting a new reference.
   * @param owner - Entity that contains the file reference.
   */
  setOwner(owner: FileReferenceOwner): void {
    this.ownerId = owner.id;
    this.ownerType = wrap(owner, true).__meta.tableName;
  }
}
