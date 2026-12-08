import { Field, ObjectType } from "@nest-boot/graphql";
import { GraphQLJSONObject } from "graphql-type-json";

/** JSON-safe CASL rule exposed to authenticated clients. */
@ObjectType({
  description:
    "A serialized CASL authorization rule describing actions and subjects permitted or denied for the current caller.",
})
export class AuthAbilityRuleType {
  /** Action names matched by the rule. */
  @Field(() => [String], {
    description:
      "Action names matched by this rule (such as `read`, `create`, `update`, `delete`, or `manage`).",
  })
  actions!: string[];

  /** Subject names matched by the rule. */
  @Field(() => [String], {
    description:
      "Domain subject names matched by this rule (such as `Issue`, `Project`, `Workspace`, or `all`).",
  })
  subjects!: string[];

  /** Optional fields constrained by the rule. */
  @Field(() => [String], {
    nullable: true,
    description:
      "Specific subject field names restricted by this rule, or null when the rule applies to all fields.",
  })
  fields!: string[] | null;

  /** Optional Mongo-style conditions constrained by the rule. */
  @Field(() => GraphQLJSONObject, {
    nullable: true,
    description:
      "MongoDB-style attribute conditions narrowing which subject instances match this rule, or null when unconditional.",
  })
  conditions!: Record<string, unknown> | null;

  /** Whether this is an inverted (`cannot`) rule. */
  @Field(() => Boolean, {
    description:
      "Whether this rule denies access (`true` for `cannot`) rather than granting it (`false` for `can`).",
  })
  inverted!: boolean;

  /** Optional human-readable denial reason. */
  @Field(() => String, {
    nullable: true,
    description:
      "Optional human-readable explanation when an inverted rule denies an action, or null if none is set.",
  })
  reason!: string | null;
}
