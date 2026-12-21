import { type Opt, type Ref } from "@mikro-orm/core";
import { Entity, ManyToOne } from "@mikro-orm/decorators/legacy";
import { Field, HideField, ObjectType } from "@nest-boot/graphql";

import { SystemApiKeyPermission } from "../enums/system-api-key-permission.enum.js";
import { ApiKey } from "./api-key.entity.js";
import { SystemAccount } from "./system-account.entity.js";

const kind = "system_account";

/** Credential owned by a SystemAccount. */
@ObjectType({
  isAbstract: true,
  description:
    "Public metadata for a platform API key owned by a non-interactive `SystemAccount`, with secret key material omitted.",
})
@Entity({ discriminatorValue: kind })
export class SystemApiKey extends ApiKey {
  override readonly kind = kind;

  @ManyToOne(() => SystemAccount, {
    ref: true,
    hidden: true,
    index: true,
    deleteRule: "cascade",
  })
  @HideField()
  declare systemAccount: Ref<SystemAccount>;

  /** Explicit grants; an empty list grants no operations. */
  @Field(() => [SystemApiKeyPermission], {
    description:
      "Explicit platform permissions granted to this API key (an empty list grants no operations).",
  })
  declare permissions: Opt<string[]>;

  /**
   * Identifier used internally by system-account key authorization.
   * @returns Identifier of the system account owning the credential.
   */
  @HideField()
  get systemAccountId(): Opt<string> {
    const account = this.systemAccount;
    if (!account) {
      throw new Error("API key has no system-account owner");
    }
    return account.id;
  }
}
