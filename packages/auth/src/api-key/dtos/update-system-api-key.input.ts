import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { SystemApiKeyPermission } from "../enums/system-api-key-permission.enum.js";

/**
 * Input for updating an API key.
 */
@InputType({
  description:
    "Changes to apply to an active system-account API key. Omit a field to keep its current value.",
})
export class UpdateSystemApiKeyInput {
  /** New API key display name. */
  @ZodField((z) => z.string().trim().min(1).max(255).optional())
  @Field(() => String, {
    nullable: true,
    description: "Replacement display name for the API key.",
  })
  name?: string;

  /** API key expiration time; null removes the expiration. */
  @ZodField((z) => z.date().nullish())
  @Field(() => Date, {
    nullable: true,
    description:
      "Replacement UTC expiration timestamp, or null to remove expiration.",
  })
  expiresAt?: Date | null;

  /** API key permissions. */
  @ZodField((z) => z.array(z.string()).nullish())
  @Field(() => [SystemApiKeyPermission], {
    nullable: true,
    description:
      "Replacement explicit platform permissions for this API key. Pass null or an empty list to remove all permissions.",
  })
  permissions?: SystemApiKeyPermission[] | null;
}
