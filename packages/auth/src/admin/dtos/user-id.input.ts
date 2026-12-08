import { Field, ID, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Identifier input shared by user-management operations. */
@InputType({
  description: "Input identifying a target platform user account by UUID.",
})
export class UserIdInput {
  /** User identifier. */
  @ZodField((z) => z.string())
  @Field(() => ID, {
    description: "UUID of the target user account.",
  })
  id!: string;
}
