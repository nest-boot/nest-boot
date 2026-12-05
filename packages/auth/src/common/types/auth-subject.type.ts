import type { SubjectType } from "@casl/ability";

import type { AuthAbility } from "../auth.ability.js";

/** Static subject type (entity class or subject name) accepted by {@link AuthAbility}. */
export type AuthSubject = Extract<
  Parameters<AuthAbility["can"]>[1],
  SubjectType
>;
