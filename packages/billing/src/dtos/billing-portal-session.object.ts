import { Field, ObjectType } from "@nest-boot/graphql";

/** GraphQL payload returned when a customer billing portal session link is created. */
@ObjectType({
  description: "Hosted customer self-service billing portal redirect session.",
})
export class BillingPortalSession {
  @Field(() => String, {
    description: "Hosted customer billing portal redirect URL.",
  })
  portalUrl!: string;

  @Field(() => Date, {
    nullable: true,
    description:
      "UTC timestamp when the portal session link expires, or null if unreported.",
  })
  expiresAt!: Date | null;
}
