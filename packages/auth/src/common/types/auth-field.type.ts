import type { AuthAbility } from "../auth.ability.js";

/** Optional field name accepted by {@link AuthAbility}. */
export type AuthField = Parameters<AuthAbility["can"]>[2];
