import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { SystemAccountPermission } from "../enums/system-account-permission.enum.js";
/** Administrator input for creating a system identity. */
@InputType({
  description:
    "Display name and platform permission ceiling for creating a non-interactive system account.",
})
export class CreateSystemAccountInput {
  /** Integration or system display name. */
  @ZodField((z) => z.string().trim().min(1).max(255))
  @Field(() => String, {
    description:
      "Human-readable name identifying the integration or system account.",
  })
  name!: string;
  /** Explicit platform grant ceiling; omitted grants no operations. */
  @ZodField((z) => z.array(z.string()).nullish())
  @Field(() => [SystemAccountPermission], {
    nullable: true,
    description:
      "Explicit platform permissions granted to this system account, capping the permissions its API keys may exercise. Defaults to empty when omitted.",
  })
  permissions?: SystemAccountPermission[] | null;
}
