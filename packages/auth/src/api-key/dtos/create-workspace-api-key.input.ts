import { Field, ID, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { WorkspaceApiKeyPermission } from "../enums/workspace-api-key-permission.enum.js";

/**
 * Input for creating an API key.
 */
@InputType({
  description:
    "Owning member, metadata, optional expiration, prefix, and scoped permissions for issuing a new workspace API key.",
})
export class CreateWorkspaceApiKeyInput {
  /** Existing owning member; omission creates a service account atomically with the key. */
  @ZodField((z) => z.string().min(1).nullish())
  @Field(() => ID, {
    nullable: true,
    description:
      "UUID of an existing `WorkspaceMember` to own the key. Omit or pass null to create a `SERVICE_ACCOUNT` member atomically.",
  })
  memberId?: string | null;

  /** API key display name. */
  @ZodField((z) => z.string().trim().min(1).max(255))
  @Field(() => String, {
    description: "Human-readable display name for the API key.",
  })
  name!: string;

  /** API key expiration time; omitted or null means no expiration. */
  @ZodField((z) => z.date().nullish())
  @Field(() => Date, {
    nullable: true,
    description:
      "Optional UTC expiration timestamp for the API key. Omit or pass null for no expiration.",
  })
  expiresAt?: Date | null;

  /** Plaintext prefix: 1–32 lowercase letters, digits, underscores, or hyphens, starting with a letter. Defaults to ws_ unless configured. */
  @ZodField((z) =>
    z
      .string()
      .min(1)
      .max(32)
      .regex(/^[a-z][a-z0-9_-]*$/u)
      .optional(),
  )
  @Field(() => String, {
    nullable: true,
    description:
      "Optional public prefix (`^[a-z][a-z0-9_-]*$`, 1–32 chars) prepended to the token. Defaults to `ws_` unless configured otherwise.",
  })
  prefix?: string;

  /** API key permissions; null inherits all owner permissions. */
  @ZodField((z) => z.array(z.string()).nullish())
  @Field(() => [WorkspaceApiKeyPermission], {
    nullable: true,
    description:
      "Scoped workspace permissions allowed for this API key. Uses configured default permissions when omitted; pass null or an empty list to inherit all allowed permissions of the owning member.",
  })
  permissions?: WorkspaceApiKeyPermission[] | null;
}
