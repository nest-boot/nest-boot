import { Field, ObjectType } from "@nest-boot/graphql";

import { UserRole } from "../../core/enums/user-role.enum.js";

/** Configured user role and its grant availability for the current principal. */
@ObjectType({
  description:
    "A configured platform user role and whether the current caller is permitted to assign it.",
})
export class UserRoleOption {
  /** Configured role name. */
  @Field(() => UserRole, {
    description: "Platform user role represented by this option.",
  })
  role!: UserRole;

  /** Whether the role is within the current principal's grant ceiling, not target authorization. */
  @Field(() => Boolean, {
    description:
      "Whether this role falls within the current caller's own grant ceiling.",
  })
  grantable!: boolean;
}
