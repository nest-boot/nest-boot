import { type Opt, t } from "@mikro-orm/core";
import {
  Entity,
  Enum,
  Filter,
  Index,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { mixinWorkspace, WorkspaceRole } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";
import { GraphQLJSONObject } from "graphql-type-json";

import { CustomFieldType } from "../enums/custom-field-type.enum.js";
import type { CustomFieldValidations } from "../types/custom-field-validations.type.js";

@ObjectType({
  description:
    "A workspace-scoped schema definition for a dynamic custom field attached to a domain resource type.",
})
@Entity()
@Filter({ name: "activeDefinition", cond: { deletedAt: null }, default: true })
@Unique({
  properties: ["workspace", "ownerType", "key"],
  where: { deletedAt: null },
})
@Index({ properties: ["id"], where: { deletedAt: { $ne: null } } })
export class CustomFieldDefinition extends mixinWorkspace(BaseEntity) {
  @Field(() => ID, {
    description: "The custom field definition's unique UUIDv7 identifier.",
  })
  declare id: Opt<string>;
  // The resolver exposes the enum generated for this application.
  @HideField()
  @Property({ type: t.text })
  ownerType!: string;
  @Field(() => String, {
    description:
      "Machine-readable snake_case field key (`^[a-z][a-z0-9_]{0,63}$`), unique per workspace and `ownerType`.",
  })
  @Property({
    type: t.text,
    check: (cols) => `${cols.key} ~ '^[a-z][a-z0-9_]{0,63}$'`,
  })
  key!: string;
  @Field(() => String, {
    description: "Human-readable display label for the custom field.",
  })
  @Property({ type: t.text })
  name!: string;
  @Field(() => String, {
    nullable: true,
    description:
      "Optional help text explaining the purpose and expected values of the custom field. Null if unset.",
  })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;
  @Field(() => CustomFieldType, {
    description: "Immutable data type of values stored for this custom field.",
  })
  @Enum(() => CustomFieldType)
  type!: CustomFieldType;
  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- The custom scalar serializes the validated JSON type.
  @Field(() => GraphQLJSONObject, {
    description:
      "Type-specific validation constraints (such as `required`, `min`, `max`, `regex`, or `choices`) enforced when values are written.",
  })
  @Property({ type: t.json, defaultRaw: "'{}'::jsonb" })
  validations: Opt<CustomFieldValidations> = {};
  @Field(() => [WorkspaceRole], {
    nullable: true,
    description:
      "Workspace roles permitted to read values of this custom field, or null when readable by all workspace roles.",
  })
  @Property({ type: t.array, nullable: true })
  readRoles: WorkspaceRole[] | null = null;
  @Field(() => [WorkspaceRole], {
    nullable: true,
    description:
      "Workspace roles permitted to modify values of this custom field (must be a subset of `readRoles`), or null when writable by all workspace roles.",
  })
  @Property({ type: t.array, nullable: true })
  writeRoles: WorkspaceRole[] | null = null;
  @Field(() => String, {
    nullable: true,
    description:
      "Lexicographical sort key controlling display order among custom field definitions for the same `ownerType`, or null if unordered.",
  })
  @Property({ type: t.text, collation: "C", nullable: true })
  position: string | null = null;
  @HideField()
  @Property({ type: t.datetime, nullable: true })
  deletedAt: Date | null = null;
  @Field(() => Date, {
    description: "When the custom field definition was created, in UTC.",
  })
  declare createdAt: Opt<Date>;
  @Field(() => Date, {
    description: "When the custom field definition was last updated, in UTC.",
  })
  declare updatedAt: Opt<Date>;
}
