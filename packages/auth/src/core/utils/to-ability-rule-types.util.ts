import { serializeAbilityRules } from "../../common/utils/serialize-ability-rules.util.js";
import { AuthAbilityRuleType } from "../dtos/auth-ability-rule-type.object.js";

/**
 * Returns graphQL rule objects with actions and subjects normalized to arrays.
 * @param rules - Authorization rules to apply.
 * @returns GraphQL rule objects with actions and subjects normalized to arrays.
 */
export function toAbilityRuleTypes(
  rules: ReturnType<typeof serializeAbilityRules>,
): AuthAbilityRuleType[] {
  return rules.map((rule) => ({
    actions: Array.isArray(rule.action) ? rule.action : [rule.action],
    subjects: Array.isArray(rule.subject) ? rule.subject : [rule.subject],
    fields:
      rule.fields === undefined
        ? null
        : Array.isArray(rule.fields)
          ? rule.fields
          : [rule.fields],
    conditions: rule.conditions ?? null,
    inverted: rule.inverted ?? false,
    reason: rule.reason ?? null,
  }));
}
