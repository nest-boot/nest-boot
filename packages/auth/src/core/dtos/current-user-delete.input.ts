import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Current-user deletion input. */
@InputType({
  description:
    "Optional verification credentials and callback URL for deleting the current user account.",
})
export class CurrentUserDeleteInput {
  /** URL used after deletion verification completes. */
  @ZodField((z) => z.string().optional())
  @Field(() => String, {
    nullable: true,
    description:
      "Optional client URL to redirect to after email deletion verification completes.",
  })
  callbackURL?: string;

  /** Current password when additional authorization is required. */
  @ZodField((z) => z.string().optional())
  @Field(() => String, {
    nullable: true,
    description:
      "Current account password when re-authentication is required to confirm deletion.",
  })
  password?: string;

  /** Account-deletion verification token. */
  @ZodField((z) => z.string().optional())
  @Field(() => String, {
    nullable: true,
    description:
      "One-time verification token confirming a pending account deletion request.",
  })
  token?: string;
}
