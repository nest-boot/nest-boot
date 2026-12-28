import { Field, ID, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Input payload for creating a hosted subscription plan-change confirmation session. */
@InputType({
  description:
    "Parameters for creating a hosted confirmation session to upgrade or downgrade an active workspace subscription plan.",
})
export class BillingPlanChangeSessionCreateInput {
  @Field(() => String, {
    description:
      "Target subscription plan key from the billing catalog (must differ from the current plan).",
  })
  @ZodField((z) => z.string().trim().min(1))
  targetPlanKey!: string;

  @Field(() => ID, {
    nullable: true,
    description:
      "Optional ID of a specific `BillingSubscription` to change; defaults to the active `default` slot subscription.",
  })
  @ZodField((z) => z.string().trim().min(1).nullish())
  subscriptionId?: string | null;

  @Field(() => String, {
    nullable: true,
    description:
      "Optional logical subscription slot name when `subscriptionId` is omitted (defaults to `default`).",
  })
  @ZodField((z) => z.string().trim().min(1).nullish())
  name?: string | null;

  @Field(() => String, {
    nullable: true,
    description:
      "Optional URL to redirect the user back to after confirming the plan change.",
  })
  @ZodField((z) => z.url().nullish())
  returnUrl?: string | null;

  @Field(() => String, {
    nullable: true,
    description:
      "Optional readable promotion code (such as `UPGRADE20`) to apply to the target subscription plan.",
  })
  @ZodField((z) => z.string().trim().min(1).max(128).nullish())
  promotionCode?: string | null;

  @Field(() => Boolean, {
    nullable: true,
    description:
      "Optional flag enabling promotion code entry on the confirmation page (when supported by the driver).",
  })
  @ZodField((z) => z.boolean().nullish())
  allowPromotionCodes?: boolean | null;
}
