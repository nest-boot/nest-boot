import type { Ref } from "@mikro-orm/core";
import { Entity, ManyToOne } from "@mikro-orm/decorators/legacy";

import { User } from "../../core/entities/user.entity.js";
import { ApiKey } from "./api-key.entity.js";

/** Credential owned by a User. */
@Entity({ discriminatorValue: "user" })
export class UserApiKeyEntity extends ApiKey {
  @ManyToOne(() => User, {
    ref: true,
    hidden: true,
    index: true,
    deleteRule: "cascade",
  })
  declare user: Ref<User>;
}
