import type { AuthAction } from "../types/auth-action.type.js";
import type { AuthField } from "../types/auth-field.type.js";
import type { AuthSubject } from "../types/auth-subject.type.js";
import type { PreAuthorizePredicate } from "../types/pre-authorize-predicate.type.js";
import { authorize } from "./authorize.util.js";
import { copyMethodMetadata } from "./copy-method-metadata.util.js";
import { getAuthAbility } from "./get-auth-ability.util.js";
import { isAsyncMethod } from "./is-async-method.util.js";
import { rejectOrThrow } from "./reject-or-throw.util.js";
import { resolvePredicateAuthorization } from "./resolve-predicate-authorization.util.js";

/**
 * Wraps a method function with a synchronous fast-path `@PreAuthorize` check
 * while preserving the method name, existing Reflect metadata, and Promise rejection semantics.
 * @param original - Original method implementation.
 * @param check - Validated shorthand tuple or custom authorization predicate.
 * @param target - Prototype or class target owning the method.
 * @param propertyKey - Method property key.
 * @returns Wrapped method function.
 */
export function wrapPreAuthorizeMethod(
  original: (...args: unknown[]) => unknown,
  check:
    | PreAuthorizePredicate
    | { action: AuthAction; subject: AuthSubject; field?: AuthField },
  target?: object,
  propertyKey?: string | symbol,
): (...args: unknown[]) => unknown {
  const isAsync = isAsyncMethod(original, target, propertyKey);
  let wrapped: (this: unknown, ...args: unknown[]) => unknown;

  if (typeof check === "function") {
    wrapped = function (this: unknown, ...args: unknown[]): unknown {
      let allowed: boolean | Promise<boolean>;
      try {
        allowed = check({ ability: getAuthAbility(), instance: this }, ...args);
      } catch (error) {
        return rejectOrThrow(isAsync, error);
      }
      return resolvePredicateAuthorization(
        allowed,
        () => original.apply(this, args),
        isAsync,
      );
    };
  } else {
    const { action, subject, field } = check;
    wrapped = function (this: unknown, ...args: unknown[]): unknown {
      try {
        if (field === undefined) {
          authorize(action, subject);
        } else {
          authorize(action, subject, field);
        }
      } catch (error) {
        return rejectOrThrow(isAsync, error);
      }
      return original.apply(this, args);
    };
  }

  copyMethodMetadata(original, wrapped);
  return wrapped;
}
