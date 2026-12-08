import { Field, ObjectType } from "@nest-boot/graphql";

/** Password-reset request result. */
@ObjectType({
  description:
    "Enumeration-safe result returned after requesting a password reset email.",
})
export class AuthRequestPasswordResetResultType {
  /** Whether the request was accepted. */
  @Field(() => Boolean, {
    description:
      "Whether the password reset request was accepted for processing.",
  })
  status!: boolean;

  /** Enumeration-safe result message. */
  @Field(() => String, {
    description:
      "Generic status message that does not disclose whether the email address is registered.",
  })
  message!: string;
}
