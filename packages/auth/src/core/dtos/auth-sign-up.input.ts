import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Email and password registration input. */
@InputType({
  description:
    "Profile details, credentials, and session options for registering a new user account.",
})
export class AuthSignUpInput {
  /** User display name. */
  @ZodField((z) => z.string().trim().min(1).max(255))
  @Field(() => String, {
    description: "Display name for the new user account.",
  })
  name!: string;

  /** User email address. */
  @ZodField((z) => z.email().max(255))
  @Field(() => String, {
    description: "Unique primary email address for the new user account.",
  })
  email!: string;

  /** Initial account password. */
  @ZodField((z) => z.string())
  @Field(() => String, {
    description:
      "Initial password meeting the active `passwordPolicy` length requirements.",
  })
  password!: string;

  /** Optional user avatar URL. */
  @ZodField((z) => z.string().max(255).optional())
  @Field(() => String, {
    nullable: true,
    description: "Optional avatar image URL for the new user profile.",
  })
  image?: string;

  /** URL used after email verification completes. */
  @ZodField((z) => z.string().optional())
  @Field(() => String, {
    nullable: true,
    description:
      "Optional client URL to redirect to after email verification completes.",
  })
  callbackURL?: string;

  /** Whether the created session should persist across browser restarts. */
  @ZodField((z) => z.boolean().optional())
  @Field(() => Boolean, {
    nullable: true,
    description:
      "Whether an automatically created session cookie should persist across browser restarts.",
  })
  rememberMe?: boolean;
}
