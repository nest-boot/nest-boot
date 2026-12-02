import type { AnyAbility } from "@casl/ability";

import type { SerializedAbilityRule } from "../interfaces/serialized-ability-rule.interface.js";
import { serializeSubject } from "./serialize-subject.util.js";

/**
 * Converts CASL rules with class subjects into JSON-safe subject names.
 * @param ability - Ability used to evaluate permissions.
 * @returns Authorization rules with serializable subject names.
 */
export function serializeAbilityRules(
  ability: AnyAbility,
): SerializedAbilityRule[] {
  return ability.rules.map((rule) => ({
    action: rule.action,
    subject: serializeSubject(rule.subject),
    ...(rule.fields === undefined ? {} : { fields: rule.fields }),
    ...(rule.conditions === undefined ? {} : { conditions: rule.conditions }),
    ...(rule.inverted === undefined ? {} : { inverted: rule.inverted }),
    ...(rule.reason === undefined ? {} : { reason: rule.reason }),
  }));
}
