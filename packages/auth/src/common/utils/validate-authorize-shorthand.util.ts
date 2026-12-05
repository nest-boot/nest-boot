import type { AuthAction } from "../types/auth-action.type.js";
import type { AuthField } from "../types/auth-field.type.js";
import type { AuthSubject } from "../types/auth-subject.type.js";
import { isSubjectType } from "./is-subject-type.util.js";

/**
 * Validates static shorthand arguments passed to `@PreAuthorize` or `@GuardAuthorize`.
 * @param action - Permission action to validate.
 * @param subject - Static subject type (entity class or subject name) to validate.
 * @param field - Optional field name to validate.
 * @returns Validated `{ action, subject, field }` tuple.
 */
export function validateAuthorizeShorthand(
  action: unknown,
  subject: unknown,
  field?: unknown,
): {
  action: AuthAction;
  subject: AuthSubject;
  field?: AuthField;
} {
  if (typeof action !== "string" || action.trim().length === 0) {
    throw new TypeError("Permission action must be a non-empty string.");
  }
  if (!isSubjectType(subject)) {
    throw new TypeError("Permission subject type is required.");
  }
  if (
    field !== undefined &&
    (typeof field !== "string" || field.trim().length === 0)
  ) {
    throw new TypeError("Permission field must be a non-empty string.");
  }

  return field === undefined ? { action, subject } : { action, subject, field };
}
