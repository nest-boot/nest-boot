import { type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  Index,
  ManyToOne,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { Workspace, workspaceScopePolicy } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";

import { CustomFieldDefinition } from "./custom-field-definition.entity.js";

@Entity({ policies: [workspaceScopePolicy()] })
@Unique({
  properties: [
    "workspace",
    "sourceEntityType",
    "sourceEntityId",
    "definition",
    "targetEntityId",
  ],
})
@Index({ properties: ["workspace", "targetEntityType", "targetEntityId"] })
export class CustomFieldReference extends BaseEntity {
  @ManyToOne(() => Workspace, { ref: true, deleteRule: "cascade" })
  workspace!: Ref<Workspace>;
  @Property({ type: t.text }) sourceEntityType!: string;
  @Property({ type: t.uuid }) sourceEntityId!: string;
  @ManyToOne(() => CustomFieldDefinition, {
    ref: true,
    joinColumns: ["definition_id", "workspace_id"],
    referencedColumnNames: ["id", "workspace_id"],
    columnTypes: ["uuid", "uuid"],
    ownColumns: ["definition_id"],
    deleteRule: "cascade",
    updateRule: "no action",
  })
  definition!: Ref<CustomFieldDefinition>;
  @Property({ type: t.text }) targetEntityType!: string;
  @Property({ type: t.uuid }) targetEntityId!: string;
}
