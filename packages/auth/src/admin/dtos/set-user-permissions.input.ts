import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { UserPermission } from "../../core/enums/user-permission.enum.js";

/** Replaces application permissions on a user. */
@InputType({
  description:
    "Complete replacement list of explicit platform permissions for a user account.",
})
export class SetUserPermissionsInput {
  /** Complete replacement permission list. */
  @ZodField((z) => z.array(z.string()))
  @Field(() => [UserPermission], {
    description:
      "Complete list of explicit platform permissions to store on the user (an empty list removes all direct grants).",
  })
  permissions!: UserPermission[];
}
