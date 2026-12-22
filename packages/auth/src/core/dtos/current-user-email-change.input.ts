import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Current-user email change input. */
@InputType({
  description:
    "The new email address and optional verification redirect URL for changing the current user's email.",
})
export class CurrentUserEmailChangeInput {
  /** New email address. */
  @ZodField((z) => z.email().max(255))
  @Field(() => String, {
    description: "Replacement email address for the current user account.",
  })
  newEmail!: string;

  /** URL used after email verification completes. */
  @ZodField((z) => z.string().optional())
  @Field(() => String, {
    nullable: true,
    description:
      "Optional client URL to redirect to after email-change verification succeeds.",
  })
  callbackURL?: string;
}
