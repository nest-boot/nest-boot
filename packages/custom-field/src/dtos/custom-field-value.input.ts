import { Field, ID, InputType } from "@nest-boot/graphql";

@InputType({
  description:
    "A single custom field value assignment identified by `definitionId` or `key`.",
})
export class CustomFieldValueInput {
  @Field(() => ID, {
    nullable: true,
    description:
      "UUID of the target `CustomFieldDefinition`. Provide either `definitionId` or `key`.",
  })
  definitionId?: string | null;
  @Field(() => String, {
    nullable: true,
    description:
      "Machine-readable `key` of the target `CustomFieldDefinition`. Provide either `key` or `definitionId`.",
  })
  key?: string | null;
  @Field(() => String, {
    nullable: true,
    description:
      "Serialized JSON or scalar string value to store for the custom field, or null to clear an optional custom field.",
  })
  value!: string | null;
}
