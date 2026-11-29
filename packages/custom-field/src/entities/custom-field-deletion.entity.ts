import { type Ref, t } from "@mikro-orm/core";
import { Entity, ManyToOne, Property } from "@mikro-orm/decorators/legacy";
import { Workspace, workspaceScopePolicy } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";

/** A durable cleanup request whose primary key is the deleted definition ID. */
@Entity({ policies: [workspaceScopePolicy()] })
export class CustomFieldDeletion extends BaseEntity {
  @ManyToOne(() => Workspace, { ref: true, deleteRule: "cascade" })
  workspace!: Ref<Workspace>;
  @Property({ type: t.text }) entityType!: string;
}
