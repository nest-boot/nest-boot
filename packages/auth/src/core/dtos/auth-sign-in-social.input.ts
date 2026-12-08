import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Social or generic OAuth sign-in input. */
@InputType({
  description:
    "Provider identifier, callback URLs, and optional OAuth parameters for starting a social or OpenID Connect sign-in flow.",
})
export class AuthSignInSocialInput {
  /** Configured provider identifier. */
  @ZodField((z) => z.string())
  @Field(() => String, {
    description:
      "Identifier of the configured social or OpenID Connect provider (from `socialProviders`).",
  })
  provider!: string;

  /** URL returned after a successful provider callback. */
  @ZodField((z) => z.string().optional())
  @Field(() => String, {
    nullable: true,
    description:
      "Optional client URL to redirect to after existing-user authentication succeeds.",
  })
  callbackURL?: string;

  /** URL returned after a newly created user's provider callback. */
  @ZodField((z) => z.string().optional())
  @Field(() => String, {
    nullable: true,
    description:
      "Optional client URL to redirect to when the provider callback creates a brand-new user account.",
  })
  newUserCallbackURL?: string;

  /** URL returned after a failed provider callback. */
  @ZodField((z) => z.string().optional())
  @Field(() => String, {
    nullable: true,
    description:
      "Optional client URL to redirect to if the provider callback fails.",
  })
  errorCallbackURL?: string;

  /** Additional OAuth scopes requested from the provider. */
  @ZodField((z) => z.array(z.string()).optional())
  @Field(() => [String], {
    nullable: true,
    description: "Additional OAuth scopes to request from the provider.",
  })
  scopes?: string[];

  /** Whether this flow may create a new user. */
  @ZodField((z) => z.boolean().optional())
  @Field(() => Boolean, {
    nullable: true,
    description:
      "Whether this social sign-in flow is permitted to provision a new user account if none exists yet.",
  })
  requestSignUp?: boolean;

  /** Optional provider login hint. */
  @ZodField((z) => z.string().optional())
  @Field(() => String, {
    nullable: true,
    description:
      "Optional `login_hint` (such as an email address) forwarded to the identity provider.",
  })
  loginHint?: string;
}
