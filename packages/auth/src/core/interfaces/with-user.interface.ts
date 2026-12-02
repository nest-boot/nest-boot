import type { Opt, Ref } from "@mikro-orm/core";

import type { User } from "../entities/user.entity.js";

/** Entity capability providing a user reference (`Opt<Ref<User>>` by default, or `Ref<User> | null` when nullable). */
export interface WithUser<TNullable extends boolean = false> {
  user: true extends TNullable ? Ref<User> | null : Opt<Ref<User>>;
}
