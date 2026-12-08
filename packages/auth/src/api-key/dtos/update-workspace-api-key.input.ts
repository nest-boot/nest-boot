import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { WorkspaceApiKeyPermission } from "../enums/workspace-api-key-permission.enum.js";

/**
 * Input for updating an API key.
 */
@InputType({
  description:
    "Changes to apply to an active workspace API key. Omit a field to keep its current value.",
})
export class UpdateWorkspaceApiKeyInput {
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
  @Field(() => [WorkspaceApiKeyPermission], {
    nullable: true,
    description:
      "Replacement scoped workspace permissions for this API key, or null to inherit all allowed permissions of the owning member.",
  })
  permissions?: WorkspaceApiKeyPermission[] | null;
}
