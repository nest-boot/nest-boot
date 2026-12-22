import { Field, ObjectType } from "@nest-boot/graphql";

import { Permission } from "../../common/enums/permission.enum.js";

/** Platform grant choice bounded by the administrator and target account. */
@ObjectType({
  description:
    "A platform permission option available for system-account API keys, bounded by the caller and owning system account.",
})
export class SystemApiKeyPermissionOption {
  /** Stored platform permission represented by this option. */
  @Field(() => Permission, {
    description: "System API key permission represented by this option.",
  })
  permission!: string;
  /** Whether the administrator may grant this permission. */
  @Field(() => Boolean, {
    description:
      "Whether the current caller and target system account permit granting this permission.",
  })
  grantable!: boolean;
  /** Whether a newly created key selects this permission by default. */
  @Field(() => Boolean, {
    description:
      "Whether newly created system API keys select this permission by default.",
  })
  default!: boolean;
}
