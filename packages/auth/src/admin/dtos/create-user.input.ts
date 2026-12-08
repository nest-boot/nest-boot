import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { UserPermission } from "../../core/enums/user-permission.enum.js";
import { UserRole } from "../../core/enums/user-role.enum.js";

/** User created through the user-management API. */
@InputType({
  description:
    "Profile details, initial password, and optional platform roles and permissions for administratively creating a user.",
})
export class CreateUserInput {
  /** Email address for the new user. */
  @ZodField((z) => z.email().max(255))
  @Field(() => String, {
    description: "Unique primary email address for the new user.",
  })
  email!: string;

  /** Display name for the new user. */
  @ZodField((z) => z.string().trim().min(1).max(255))
  @Field(() => String, {
    description: "Display name for the new user.",
  })
  name!: string;

  /** Initial credential password. */
  @ZodField((z) => z.string())
  @Field(() => String, {
    description:
      "Initial credential password meeting the active `passwordPolicy` limits.",
  })
  password!: string;

  /** Initial application roles. */
  @ZodField((z) => z.array(z.string()).optional())
  @Field(() => [UserRole], {
    nullable: true,
    description:
      "Initial platform roles to assign to the user. Defaults to the configured default user role when omitted.",
  })
  roles?: UserRole[];

  /** Direct user-administration permissions. */
  @ZodField((z) => z.array(z.string()).optional())
  @Field(() => [UserPermission], {
    nullable: true,
    description:
      "Additional explicit platform permissions granted directly to the user.",
  })
  permissions?: UserPermission[];
}
