import { Field, Int, ObjectType } from "@nest-boot/graphql";

/** Public password length policy used by credential forms. */
@ObjectType({
  description:
    "Password length bounds enforced for credential registration and password changes.",
})
export class PasswordPolicy {
  /** Minimum length accepted for a new password. */
  @Field(() => Int, {
    description: "Minimum character length accepted for a password.",
  })
  minLength!: number;

  /** Maximum length accepted for a new password. */
  @Field(() => Int, {
    description: "Maximum character length accepted for a password.",
  })
  maxLength!: number;
}
