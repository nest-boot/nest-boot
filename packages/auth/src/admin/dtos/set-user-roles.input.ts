import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { UserRole } from "../../core/enums/user-role.enum.js";

/** Replaces application roles on a user. */
@InputType({
  description:
    "Complete replacement list of platform roles for a user account.",
})
export class SetUserRolesInput {
  /** Complete replacement role list. */
  @ZodField((z) => z.array(z.string()))
  @Field(() => [UserRole], {
    description: "Complete list of platform roles to assign to the user.",
  })
  roles!: UserRole[];
}
