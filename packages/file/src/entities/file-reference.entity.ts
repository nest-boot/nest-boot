import { type Ref, ref, t, wrap } from "@mikro-orm/core";
import {
  Entity,
  ManyToOne,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { User, Workspace } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";

import type { FileReferenceOwner } from "../types/file-reference-owner.type.js";
import { resolveOwnerMetadataScope } from "../utils/resolve-owner-metadata-scope.util.js";
import { File } from "./file.entity.js";

@Entity()
@Unique({ properties: ["ownerType", "ownerId", "file"] })
export class FileReference extends BaseEntity {
  // eslint-disable-next-line nest-boot/database-entity-property-config-from-types -- Registered conditionally by createFileReferenceSchema when user files are enabled.
  user: Ref<User> | null = null;

  // eslint-disable-next-line nest-boot/database-entity-property-config-from-types -- Registered conditionally by createFileReferenceSchema when workspace files are enabled.
  workspace: Ref<Workspace> | null = null;

  @Property({ type: t.text })
  ownerType!: string;

  @Property({ type: t.uuid })
  ownerId!: string;

  @ManyToOne(() => File, { ref: true, deleteRule: "cascade" })
  file!: Ref<File>;

  /**
   * Assigns the polymorphic owner and its owning user or workspace scope.
   * @param owner - Entity that contains the file reference.
   */
  setOwner(owner: FileReferenceOwner): void {
    const meta = wrap(owner, true).__meta;
    const scope = resolveOwnerMetadataScope(meta);
    if (scope === "workspace") {
      const workspace =
        owner instanceof Workspace
          ? ref(owner)
          : "workspace" in owner
            ? owner.workspace
            : null;
      if (!workspace) {
        throw new TypeError(
          "File reference owner must belong to a user or workspace",
        );
      }
      this.workspace = workspace;
      this.user = null;
    } else {
      const user =
        owner instanceof User
          ? ref(owner)
          : "user" in owner
            ? owner.user
            : null;
      if (!user) {
        throw new TypeError(
          "File reference owner must belong to a user or workspace",
        );
      }
      this.user = user;
      this.workspace = null;
    }
    this.ownerId = owner.id;
    this.ownerType = meta.tableName;
  }
}
