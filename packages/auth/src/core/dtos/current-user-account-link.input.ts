import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Starts a social or OpenID Connect account-linking flow. */
@InputType({
  description:
    "Provider identifier, callback URLs, and optional OAuth parameters for linking a social or OpenID Connect account to the current user.",
})
export class CurrentUserAccountLinkInput {
  /** Configured provider identifier. */
  @ZodField((z) => z.string())
  @Field(() => String, {
    description:
      "Identifier of the configured social or OpenID Connect provider (from `socialProviders`).",
  })
  provider!: string;

  /** URL returned to after a successful provider callback. */
  @ZodField((z) => z.string().optional())
  @Field(() => String, {
    nullable: true,
    description:
      "Optional client URL to redirect to after the provider callback succeeds.",
  })
  callbackURL?: string;

  /** URL returned to after a failed provider callback. */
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

  /** Optional provider login hint. */
  @ZodField((z) => z.string().optional())
  @Field(() => String, {
    nullable: true,
    description:
      "Optional `login_hint` (such as an email address) forwarded to the identity provider.",
  })
  loginHint?: string;
}
