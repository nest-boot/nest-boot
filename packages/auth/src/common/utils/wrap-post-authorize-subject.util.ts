import { type Subject, subject as caslSubject } from "@casl/ability";
import { ForbiddenException } from "@nestjs/common";

import type { AuthSubject } from "../types/auth-subject.type.js";

/**
 * Wraps a non-nullish entity return value so CASL evaluates conditions strictly
 * against `target` without mutating the returned object in place.
 * Rejects non-object scalar values because entity shorthand cannot verify record ownership on scalars.
 * @param target - Entity class or subject type name declared in `@PostAuthorize`.
 * @param resolved - Non-nullish value returned by the decorated method.
 * @returns Subject value ready for `ability.authorize(...)`.
 */
export function wrapPostAuthorizeSubject(
  target: AuthSubject,
  resolved: unknown,
): Subject {
  if (typeof resolved !== "object" || resolved === null) {
    throw new ForbiddenException(
      "Entity shorthand @PostAuthorize requires an object result; use a predicate for scalar values",
    );
  }

  if (typeof target === "function") {
    if (resolved.constructor === target) {
      return resolved as Subject;
    }
    return Object.create(resolved, {
      constructor: { value: target, configurable: true },
    }) as Subject;
  }

  return caslSubject(
    target,
    Object.create(resolved) as Record<PropertyKey, unknown>,
  );
}
