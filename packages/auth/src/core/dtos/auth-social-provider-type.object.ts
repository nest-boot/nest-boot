import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Social or generic OAuth provider enabled by the server. */
@ObjectType({
  description:
    "An external social or OpenID Connect authentication provider enabled on this server.",
})
export class AuthSocialProviderType {
  /** Stable provider identifier. */
  @Field(() => ID, {
    description:
      "Stable provider identifier passed as `provider` to `signInSocial` or `linkCurrentUserAccount`.",
  })
  id!: string;

  /** Human-readable provider name. */
  @Field(() => String, {
    description: "Human-readable display name of the identity provider.",
  })
  name!: string;
}
