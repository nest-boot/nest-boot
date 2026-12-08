import type { Ref } from "@mikro-orm/core";
import { Field, HideField, ObjectType } from "@nest-boot/graphql";

import { User } from "../../core/entities/user.entity.js";
import { UserApiKeyPermission } from "../enums/user-api-key-permission.enum.js";
import { ApiKeyObject } from "./api-key.object.js";

/** User-key authorization view of a credential persisted as ApiKey. */
@ObjectType({
  isAbstract: true,
  description:
    "Public metadata for a personal API key owned by a `User` account, with secret key material omitted.",
})
export class UserApiKey extends ApiKeyObject {
  /**
   * Owner kind represented by this API view.
   * @returns Concrete kind of the polymorphic credential owner.
   */
  override get ownerType(): "user" {
    return "user";
  }

  /** Concrete owning identity for this public credential view. */
  @HideField()
  declare owner: Ref<User>;

  /**
   * Reference to the owning user.
   * @returns Required owner reference for this credential kind.
   */
  override get user(): Ref<User> {
    return this.owner;
  }
  override set user(owner: Ref<User> | User | undefined) {
    super.user = owner;
  }

  /**
   * Reference to the user who created this credential.
   * @returns Creator user reference, or null.
   */
  get createdBy(): Ref<User> | null {
    return this.createdByUser ?? null;
  }

  /**
   * Reference to the user who last modified this credential.
   * @returns Modifier user reference, or null.
   */
  get lastModifiedBy(): Ref<User> | null {
    return this.lastModifiedByUser ?? null;
  }

  /**
   * Reference to the user who permanently revoked this credential.
   * @returns Revoker user reference, or null.
   */
  get revokedBy(): Ref<User> | null {
    return this.revokedByUser ?? null;
  }

  /** Operations allowed by this credential. */
  @Field(() => [UserApiKeyPermission], {
    description:
      "Scoped permissions granted to this personal API key (an empty list inherits the owner's allowed permissions).",
  })
  declare permissions: string[];
}
