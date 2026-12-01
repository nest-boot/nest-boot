import { type Opt, type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  Enum,
  Filter,
  Index,
  ManyToOne,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import {
  Workspace,
  WorkspaceRole,
  workspaceScopePolicy,
} from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";
import { GraphQLJSONObject } from "graphql-type-json";

import { CustomFieldType } from "../enums/custom-field-type.enum.js";
import type { CustomFieldValidations } from "../types/custom-field-validations.type.js";

@ObjectType()
@Entity({ policies: [workspaceScopePolicy()] })
@Filter({ name: "activeDefinition", cond: { deletedAt: null }, default: true })
@Unique({
  properties: ["workspace", "ownerType", "key"],
  where: { deletedAt: null },
})
@Index({ properties: ["id"], where: { deletedAt: { $ne: null } } })
export class CustomFieldDefinition extends BaseEntity {
  @Field(() => ID) declare id: Opt<string>;
  @ManyToOne(() => Workspace, { ref: true, deleteRule: "cascade" })
  workspace!: Ref<Workspace>;
  // The resolver exposes the enum generated for this application.
  @HideField()
  @Property({ type: t.text })
  ownerType!: string;
  @Field(() => String)
  @Property({
    type: t.text,
    check: (cols) => `${cols.key} ~ '^[a-z][a-z0-9_]{0,63}$'`,
  })
  key!: string;
  @Field(() => String) @Property({ type: t.text }) name!: string;
  @Field(() => String, { nullable: true })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;
  @Field(() => CustomFieldType)
  @Enum(() => CustomFieldType)
  type!: CustomFieldType;
  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- The custom scalar serializes the validated JSON type.
  @Field(() => GraphQLJSONObject)
  @Property({ type: t.json, defaultRaw: "'{}'::jsonb" })
  validations: Opt<CustomFieldValidations> = {};
  @Field(() => [WorkspaceRole], { nullable: true })
  @Property({ type: t.array, nullable: true })
  readRoles: WorkspaceRole[] | null = null;
  @Field(() => [WorkspaceRole], { nullable: true })
  @Property({ type: t.array, nullable: true })
  writeRoles: WorkspaceRole[] | null = null;
  @Field(() => String, { nullable: true })
  @Property({ type: t.text, collation: "C", nullable: true })
  position: string | null = null;
  @HideField()
  @Property({ type: t.datetime, nullable: true })
  deletedAt: Date | null = null;
  @Field(() => Date) declare createdAt: Opt<Date>;
  @Field(() => Date) declare updatedAt: Opt<Date>;
}
