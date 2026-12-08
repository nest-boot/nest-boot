import { Field, ObjectType } from "@nest-boot/graphql";

import { User } from "../entities/user.entity.js";

/** Email sign-in result. */
@ObjectType({
  description:
    "Authenticated user, session token, and redirect metadata returned after email/password sign-in.",
})
export class AuthSignInResultType {
  /** Whether the caller should redirect. */
  @Field(() => Boolean, {
    description: "Whether the client should navigate to `url`.",
  })
  redirect!: boolean;

  /** Created session token. */
  @Field(() => String, {
    description: "Opaque session token issued for the authenticated session.",
  })
  token!: string;

  /** Optional redirect target. */
  @Field(() => String, {
    nullable: true,
    description:
      "Post-authentication redirect URL when `redirect` is true, or null otherwise.",
  })
  url!: string | null;

  /** Authenticated user. */
  @Field(() => User, {
    description: "The authenticated user account.",
  })
  user!: User;
}
