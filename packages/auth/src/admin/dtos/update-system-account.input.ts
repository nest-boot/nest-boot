import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { SystemAccountPermission } from "../enums/system-account-permission.enum.js";
/** Administrator changes to an independent system identity. */
@InputType({
  description:
    "Changes to apply to an existing platform system account. Omit a field to keep its current value.",
})
export class UpdateSystemAccountInput {
  /** New display name. */
  @ZodField((z) => z.string().trim().min(1).max(255).optional())
  @Field(() => String, {
    nullable: true,
    description: "Replacement human-readable name for the system account.",
  })
  name?: string;
  /** Whether all credentials of the account can authenticate. */
  @ZodField((z) => z.boolean().optional())
  @Field(() => Boolean, {
    nullable: true,
    description:
      "Whether API keys owned by this system account are allowed to authenticate (`false` disables all its keys immediately).",
  })
  enabled?: boolean;
  /** Updated explicit grant ceiling; null removes all grants. */
  @ZodField((z) => z.array(z.string()).nullish())
  @Field(() => [SystemAccountPermission], {
    nullable: true,
    description:
      "Replacement platform permission ceiling for this system account. Pass null or an empty list to remove all grants.",
  })
  permissions?: SystemAccountPermission[] | null;
}
