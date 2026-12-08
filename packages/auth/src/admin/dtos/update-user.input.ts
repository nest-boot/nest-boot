import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Fields an administrator can update directly. */
@InputType({
  description:
    "Profile and email fields an administrator can update on a user account. Omit a field to keep its current value.",
})
export class UpdateUserInput {
  /** Replacement email address. */
  @ZodField((z) => z.email().max(255).optional())
  @Field(() => String, {
    nullable: true,
    description: "Replacement primary email address for the user.",
  })
  email?: string;

  /** Whether the replacement email is verified. */
  @ZodField((z) => z.boolean().optional())
  @Field(() => Boolean, {
    nullable: true,
    description: "Whether the user's email address is marked as verified.",
  })
  emailVerified?: boolean;

  /** Replacement display name. */
  @ZodField((z) => z.string().trim().min(1).max(255).optional())
  @Field(() => String, {
    nullable: true,
    description: "Replacement display name for the user.",
  })
  name?: string;

  /** Replacement avatar URL, or null to clear it. */
  @ZodField((z) => z.string().max(255).nullish())
  @Field(() => String, {
    nullable: true,
    description: "Replacement avatar image URL, or null to clear it.",
  })
  image?: string | null;
}
