import { Field, ID, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { SystemApiKeyPermission } from "../enums/system-api-key-permission.enum.js";

/**
 * Input for creating an API key.
 */
@InputType({
  description:
    "Metadata, optional expiration, prefix, and platform permissions for issuing a new system-account API key.",
})
export class CreateSystemApiKeyInput {
  /** Existing system account; omission creates one atomically with the key. */
  @ZodField((z) => z.string().min(1).nullish())
  @Field(() => ID, {
    nullable: true,
    description:
      "UUID of an existing `SystemAccount` to own the key. Omit or pass null to create a new system account atomically.",
  })
  systemAccountId?: string | null;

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

  /** Plaintext prefix: 1–32 lowercase letters, digits, underscores, or hyphens, starting with a letter. Defaults to sys_ unless configured. */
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
      "Optional public prefix (`^[a-z][a-z0-9_-]*$`, 1–32 chars) prepended to the token. Defaults to `sys_` unless configured otherwise.",
  })
  prefix?: string;

  /** API key permissions; null grants no operations. */
  @ZodField((z) => z.array(z.string()).nullish())
  @Field(() => [SystemApiKeyPermission], {
    nullable: true,
    description:
      "Explicit platform permissions granted to this API key, bounded by the owning system account. Uses configured default permissions when omitted; null or empty grants no operations.",
  })
  permissions?: SystemApiKeyPermission[] | null;
}
