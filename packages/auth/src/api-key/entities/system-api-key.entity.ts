import type { Ref } from "@mikro-orm/core";
import { Entity, ManyToOne } from "@mikro-orm/decorators/legacy";

import { ApiKey } from "./api-key.entity.js";
import { SystemAccount } from "./system-account.entity.js";

/** Credential owned by a SystemAccount. */
@Entity({ discriminatorValue: "system_account" })
export class SystemApiKeyEntity extends ApiKey {
  @ManyToOne(() => SystemAccount, {
    ref: true,
    hidden: true,
    index: true,
    deleteRule: "cascade",
  })
  declare systemAccount: Ref<SystemAccount>;
}
