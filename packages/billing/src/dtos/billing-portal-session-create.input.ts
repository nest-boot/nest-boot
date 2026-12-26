import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Input payload for generating a customer self-service billing portal link. */
@InputType({
  description:
    "Parameters for creating a hosted customer self-service billing portal session for the active workspace.",
})
export class BillingPortalSessionCreateInput {
  @Field(() => String, {
    nullable: true,
    description:
      "Optional billing driver identifier; defaults to the active subscription's driver or the default driver.",
  })
  @ZodField((z) => z.string().trim().min(1).nullish())
  driver?: string | null;

  @Field(() => String, {
    nullable: true,
    description:
      "Optional URL to return the user to when leaving the hosted billing portal.",
  })
  @ZodField((z) => z.url().nullish())
  returnUrl?: string | null;
}
