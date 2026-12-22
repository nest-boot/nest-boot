import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Registration result without user relations that require an authenticated session. */
@ObjectType({
  description:
    "Created user identifier and optional session token returned after account registration.",
})
export class AuthSignUpPayload {
  /** Identifier of the registered user. */
  @Field(() => ID, {
    description: "ID of the newly registered user account.",
  })
  id!: string;

  /** Session token, or null when registration requires email verification. */
  @Field(() => String, {
    nullable: true,
    description:
      "Session token issued immediately upon sign-up, or null when email verification is required before signing in.",
  })
  token!: string | null;
}
