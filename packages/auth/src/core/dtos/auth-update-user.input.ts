import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Current-user profile update input. */
@InputType({
  description:
    "Profile fields to update on the current authenticated user. Omit a field to keep its current value.",
})
export class AuthUpdateUserInput {
  /** New user display name. */
  @ZodField((z) => z.string().trim().min(1).max(255).optional())
  @Field(() => String, {
    nullable: true,
    description: "Replacement display name for the current user.",
  })
  name?: string;

  /** New avatar URL, or `null` to remove the avatar. */
  @ZodField((z) => z.string().max(255).nullish())
  @Field(() => String, {
    nullable: true,
    description: "Replacement avatar image URL, or null to remove the avatar.",
  })
  image?: string | null;
}
