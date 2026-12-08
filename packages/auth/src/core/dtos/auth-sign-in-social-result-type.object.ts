import { Field, ObjectType } from "@nest-boot/graphql";

import { User } from "../entities/user.entity.js";

/** Social or generic OAuth sign-in result. */
@ObjectType({
  description:
    "Authorization redirect URL or direct session result returned when initiating social or OpenID Connect sign-in.",
})
export class AuthSignInSocialResultType {
  /** Whether the browser should navigate to the provider URL. */
  @Field(() => Boolean, {
    description:
      "Whether the client should navigate the browser to `url` to complete OAuth authorization.",
  })
  redirect!: boolean;

  /** Provider authorization URL for redirect flows. */
  @Field(() => String, {
    nullable: true,
    description:
      "External identity provider authorization URL for redirect-based OAuth flows, or null for direct token exchange.",
  })
  url!: string | null;

  /** Session token returned by direct token flows. */
  @Field(() => String, {
    nullable: true,
    description:
      "Session token issued immediately by direct token flows, or null when browser redirect is required.",
  })
  token!: string | null;

  /** Authenticated user returned by direct token flows. */
  @Field(() => User, {
    nullable: true,
    description:
      "Authenticated user returned by direct token flows, or null when browser redirect is required.",
  })
  user!: User | null;
}
