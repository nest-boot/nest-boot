import type {
  AbilityTuple,
  MongoQuery,
  RawRuleFrom,
  SubjectType,
} from "@casl/ability";

/**
 * Builds and normalizes authorization rules from an explicit identity snapshot.
 * @param rules - Authorization rules to normalize.
 */
export function addSubjectAliases(
  rules: RawRuleFrom<AbilityTuple, MongoQuery>[],
): void {
  const classes = new Map<string, SubjectType>();
  for (const rule of rules) {
    for (const target of Array.isArray(rule.subject)
      ? rule.subject
      : [rule.subject]) {
      if (typeof target === "function") {
        classes.set(target.name, target);
      }
    }
  }
  for (const rule of rules) {
    const targets = Array.isArray(rule.subject) ? rule.subject : [rule.subject];
    rule.subject = [
      ...new Set(
        targets.flatMap((target) => {
          if (typeof target === "function") {
            return [target, target.name];
          }
          const constructor = classes.get(target);
          return constructor ? [constructor, target] : [target];
        }),
      ),
    ];
  }
}
