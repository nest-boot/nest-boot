import type { SubjectType } from "@casl/ability";

const CLASS_CONSTRUCTOR_PATTERN = /^class(?:\s|\{)/;

/**
 * Determines whether a value passed to `Can` is a static subject type rather than a callback.
 * @param value - Candidate subject type or callback.
 * @returns `true` when the value is a non-empty subject name or ES class constructor.
 */
export function isSubjectType(value: unknown): value is SubjectType {
  if (typeof value === "string") {
    return value.length > 0;
  }

  if (typeof value !== "function") {
    return false;
  }

  return CLASS_CONSTRUCTOR_PATTERN.test(
    Function.prototype.toString.call(value),
  );
}
