import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Password replacement performed by an administrator. */
@InputType({
  description:
    "Replacement password for administratively resetting a user's credential password.",
})
export class SetUserPasswordInput {
  /** Replacement credential password. */
  @ZodField((z) => z.string())
  @Field(() => String, {
    description:
      "Replacement password meeting the active `passwordPolicy` length limits.",
  })
  password!: string;
}
