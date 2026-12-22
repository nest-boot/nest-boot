import { Field, ObjectType } from "@nest-boot/graphql";

import { Permission } from "../../common/enums/permission.enum.js";

/** A user API-key permission and whether the caller may grant it. */
@ObjectType({
  description:
    "A permission option in the personal API-key catalog and whether the current user can grant it.",
})
export class UserApiKeyPermissionOption {
  /** Permission from the complete API-key catalog. */
  @Field(() => Permission, {
    description: "Personal API key permission represented by this option.",
  })
  permission!: string;

  /** Includes configuration limits and the caller's grant ceiling. */
  @Field(() => Boolean, {
    description:
      "Whether the current user is allowed to grant this permission on a personal API key.",
  })
  grantable!: boolean;

  /** Whether configuration selects this permission by default, independently of grantability. */
  @Field(() => Boolean, {
    description:
      "Whether configuration selects this permission by default for new personal API keys.",
  })
  default!: boolean;
}
