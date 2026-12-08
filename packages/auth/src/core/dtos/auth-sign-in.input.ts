import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Email and password sign-in input. */
@InputType({
  description:
    "Email address, password, and session persistence options for credential sign-in.",
})
export class AuthSignInInput {
  /** User email address. */
  @ZodField((z) => z.email().max(255))
  @Field(() => String, {
    description: "Email address of the user account.",
  })
  email!: string;

  /** Account password. */
  @ZodField((z) => z.string())
  @Field(() => String, {
    description: "Plaintext password for credential authentication.",
  })
  password!: string;

  /** URL returned after successful authentication. */
  @ZodField((z) => z.string().optional())
  @Field(() => String, {
    nullable: true,
    description:
      "Optional client URL returned in the sign-in result or email verification flow.",
  })
  callbackURL?: string;

  /** Whether the created session should persist across browser restarts. */
  @ZodField((z) => z.boolean().optional())
  @Field(() => Boolean, {
    nullable: true,
    description:
      "Whether the session cookie should persist across browser restarts (`true` by default).",
  })
  rememberMe?: boolean;
}
