import type { AuthAbility } from "../auth.ability.js";

/** Permission action accepted by {@link AuthAbility}. */
export type AuthAction = Parameters<AuthAbility["can"]>[0];
