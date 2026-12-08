import { Field, ObjectType } from "@nest-boot/graphql";

import { UserPermission } from "../../core/enums/user-permission.enum.js";

/** Configured user permission and its grant availability for the current principal. */
@ObjectType({
  description:
    "A configured platform user permission and whether the current caller is permitted to grant it.",
})
export class UserPermissionOption {
  /** Configured permission value. */
  @Field(() => UserPermission, {
    description: "Platform user permission represented by this option.",
  })
  permission!: UserPermission;

  /** Whether this permission is within the principal's grant ceiling, not target authorization. */
  @Field(() => Boolean, {
    description:
      "Whether this permission falls within the current caller's own grant ceiling.",
  })
  grantable!: boolean;
}
