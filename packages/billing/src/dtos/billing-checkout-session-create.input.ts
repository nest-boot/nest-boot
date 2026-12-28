import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Input payload for initiating a workspace subscription or prepaid top-up checkout session. */
@InputType({
  description:
    "Parameters for creating a hosted checkout session for a subscription plan or prepaid Credits top-up pack.",
})
export class BillingCheckoutSessionCreateInput {
  @Field(() => String, {
    description:
      "Catalog key of the subscription plan or prepaid top-up pack to purchase.",
  })
  @ZodField((z) => z.string().trim().min(1))
  itemKey!: string;

  @Field(() => String, {
    nullable: true,
    description:
      "Optional billing driver identifier (such as `stripe` or `waffo-pancake`); defaults to the configured default driver.",
  })
  @ZodField((z) => z.string().trim().min(1).nullish())
  driver?: string | null;

  @Field(() => String, {
    nullable: true,
    description:
      "Optional URL to redirect the user to upon successful payment completion.",
  })
  @ZodField((z) => z.url().nullish())
  successUrl?: string | null;

  @Field(() => String, {
    nullable: true,
    description:
      "Optional URL to redirect the user to if checkout is canceled.",
  })
  @ZodField((z) => z.url().nullish())
  cancelUrl?: string | null;

  @Field(() => String, {
    nullable: true,
    description:
      "Optional readable promotion code (such as `LAUNCH50`) to pre-apply on the hosted checkout session.",
  })
  @ZodField((z) => z.string().trim().min(1).max(128).nullish())
  promotionCode?: string | null;

  @Field(() => Boolean, {
    nullable: true,
    description:
      "Optional flag enabling promotion or coupon code entry on the hosted checkout page.",
  })
  @ZodField((z) => z.boolean().nullish())
  allowPromotionCodes?: boolean | null;
}
