import type { Opt, Ref } from "@mikro-orm/core";
import { Entity, ManyToOne } from "@mikro-orm/decorators/legacy";

import { ApiKey } from "./api-key.entity.js";
import { SystemAccount } from "./system-account.entity.js";

/** Credential owned by a SystemAccount. */
@Entity({ discriminatorValue: "system_account" })
export class SystemApiKeyEntity extends ApiKey {
  // eslint-disable-next-line nest-boot/database-entity-property-config-from-types -- The root maps the discriminator. Initialize it for authorization before flush.
  override readonly kind: Opt<"system_account"> = "system_account";

  @ManyToOne(() => SystemAccount, {
    ref: true,
    hidden: true,
    index: true,
    deleteRule: "cascade",
  })
  declare systemAccount: Ref<SystemAccount>;

  /** @returns The owning SystemAccount reference. */
  override get owner(): Opt<Ref<SystemAccount>> {
    return this.systemAccount;
  }
}
