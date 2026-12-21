import type { Opt, Ref } from "@mikro-orm/core";
import { Entity, ManyToOne } from "@mikro-orm/decorators/legacy";

import { User } from "../../core/entities/user.entity.js";
import { ApiKey } from "./api-key.entity.js";

/** Credential owned by a User. */
@Entity({ discriminatorValue: "user" })
export class UserApiKeyEntity extends ApiKey {
  // eslint-disable-next-line nest-boot/database-entity-property-config-from-types -- The root maps the discriminator. Initialize it for authorization before flush.
  override readonly kind: Opt<"user"> = "user";

  @ManyToOne(() => User, {
    ref: true,
    hidden: true,
    index: true,
    deleteRule: "cascade",
  })
  declare user: Ref<User>;

  /** @returns The owning User reference. */
  override get owner(): Opt<Ref<User>> {
    return this.user;
  }
}
