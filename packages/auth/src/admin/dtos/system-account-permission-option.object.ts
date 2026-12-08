import { Field, ObjectType } from "@nest-boot/graphql";

import { SystemAccountPermission } from "../enums/system-account-permission.enum.js";

/** Platform grant choice bounded by the administrator and target account. */
@ObjectType({
  description:
    "A platform permission option available for system accounts, indicating whether the caller can grant it.",
})
export class SystemAccountPermissionOption {
  /** Stored platform permission represented by this option. */
  @Field(() => SystemAccountPermission, {
    description: "Platform permission represented by this option.",
  })
  permission!: SystemAccountPermission;
  /** Whether the administrator may grant this permission. */
  @Field(() => Boolean, {
    description:
      "Whether the current caller holds sufficient privileges to grant this permission.",
  })
  grantable!: boolean;
  /** Whether a newly created key selects this permission by default. */
  @Field(() => Boolean, {
    description:
      "Whether this permission is selected by default when creating a system account.",
  })
  default!: boolean;
}
