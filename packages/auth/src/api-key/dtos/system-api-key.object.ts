import type { Ref } from "@mikro-orm/core";
import { Field, HideField, ObjectType } from "@nest-boot/graphql";

import { User } from "../../core/entities/user.entity.js";
import { SystemAccount } from "../entities/system-account.entity.js";
import { SystemApiKeyPermission } from "../enums/system-api-key-permission.enum.js";
import { ApiKeyObject } from "./api-key.object.js";

/** authorization view of a key owned by an independent platform system account. */
@ObjectType({
  isAbstract: true,
  description:
    "Public metadata for a platform API key owned by a non-interactive `SystemAccount`, with secret key material omitted.",
})
export class SystemApiKey extends ApiKeyObject {
  /**
   * Credential kind represented by this DTO.
   * @returns Value for the credential identity or authorization condition.
   */
  override get ownerType(): "system_account" {
    return "system_account";
  }
  /** Concrete owning identity for this public credential view. */
  @HideField()
  declare owner: Ref<SystemAccount>;

  /**
   * Reference to the owning systemAccount.
   * @returns Required owner reference for this credential kind.
   */
  override get systemAccount(): Ref<SystemAccount> {
    return this.owner;
  }

  /**
   * Reference to the administrator who created this credential.
   * @returns Creator user reference, or null.
   */
  get createdBy(): Ref<User> | null {
    return this.createdByUser ?? null;
  }

  /**
   * Reference to the administrator who last modified this credential.
   * @returns Modifier user reference, or null.
   */
  get lastModifiedBy(): Ref<User> | null {
    return this.lastModifiedByUser ?? null;
  }

  /**
   * Reference to the administrator who permanently revoked this credential.
   * @returns Revoker user reference, or null.
   */
  get revokedBy(): Ref<User> | null {
    return this.revokedByUser ?? null;
  }

  /** Explicit grants; an empty list grants no operations. */
  @Field(() => [SystemApiKeyPermission], {
    description:
      "Explicit platform permissions granted to this API key (an empty list grants no operations).",
  })
  declare permissions: string[];
}
