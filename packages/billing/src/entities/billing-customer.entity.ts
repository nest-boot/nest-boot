import { type Opt, t } from "@mikro-orm/core";
import { Entity, Property, Unique } from "@mikro-orm/decorators/legacy";
import { mixinWorkspace } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";

/** Mapping between a workspace and an external customer record on a payment driver. */
@ObjectType({
  description:
    "External payment provider customer record bound to a workspace.",
})
@Entity()
@Unique({ properties: ["workspace", "driver"] })
@Unique({ properties: ["driver", "externalCustomerId"] })
export class BillingCustomer extends mixinWorkspace(BaseEntity) {
  @Field(() => ID, {
    description: "The customer mapping's unique UUIDv7 identifier.",
  })
  declare id: Opt<string>;

  @Property({ type: t.text })
  @Field(() => String, {
    description:
      "Identifier of the payment driver owning this customer record (such as `stripe` or `waffo-pancake`).",
  })
  driver!: string;

  @Property({ type: t.text })
  @Field(() => ID, {
    description: "Remote customer identifier assigned by the payment provider.",
  })
  externalCustomerId!: string;

  @Property({ type: t.text, nullable: true })
  @Field(() => String, {
    nullable: true,
    description:
      "Billing email address associated with the remote customer, or null if unknown.",
  })
  email: string | null = null;

  @Property({ type: t.json, defaultRaw: "'{}'::jsonb" })
  @HideField()
  providerMetadata: Opt<Record<string, unknown>> = {};

  @Field(() => Date, {
    description: "When the customer mapping was created, in UTC.",
  })
  declare createdAt: Opt<Date>;

  @Field(() => Date, {
    description: "When the customer mapping was last updated, in UTC.",
  })
  declare updatedAt: Opt<Date>;
}
