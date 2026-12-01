import type { SerializedAbilityRule } from "../interfaces/serialized-ability-rule.interface.js";
import { serializeSingleSubject } from "./serialize-single-subject.util.js";

/**
 * Returns one subject name or an array of subject names.
 * @param subject - Resource instance or type to authorize.
 * @returns One subject name or an array of subject names.
 */
export function serializeSubject(
  subject: unknown,
): SerializedAbilityRule["subject"] {
  if (Array.isArray(subject)) {
    return [...new Set(subject.map(serializeSingleSubject))];
  }
  return serializeSingleSubject(subject);
}
