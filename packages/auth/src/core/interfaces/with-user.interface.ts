import type { Opt, Ref } from "@mikro-orm/core";

import type { User } from "../entities/user.entity.js";

/** Entity capability providing a required user reference with session default. */
export interface WithUser {
  user: Opt<Ref<User>>;
}
