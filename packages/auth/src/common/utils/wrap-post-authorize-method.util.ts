import { isPromise } from "node:util/types";

import type { Subject } from "@casl/ability";
import { ForbiddenException } from "@nestjs/common";
import { concatMap, from, isObservable, map, of } from "rxjs";

import type { AuthAction } from "../types/auth-action.type.js";
import type { PostAuthorizePredicate } from "../types/post-authorize-predicate.type.js";
import { authorize } from "./authorize.util.js";
import { copyMethodMetadata } from "./copy-method-metadata.util.js";
import { getAuthAbility } from "./get-auth-ability.util.js";
import { isAsyncMethod } from "./is-async-method.util.js";
import { rejectOrThrow } from "./reject-or-throw.util.js";
import { resolvePredicateAuthorization } from "./resolve-predicate-authorization.util.js";

/**
 * Wraps a method function with a `@PostAuthorize` check while invoking the underlying method
 * synchronously (preserving DataLoader batching), supporting Promise and RxJS Observable results,
 * and preserving the method name, Promise rejection semantics, and Reflect metadata.
 * @param original - Original method implementation.
 * @param check - Shorthand action or custom post-authorization predicate.
 * @param target - Prototype or class target owning the method.
 * @param propertyKey - Method property key.
 * @returns Wrapped method function.
 */
export function wrapPostAuthorizeMethod(
  original: (...args: unknown[]) => unknown,
  check: AuthAction | PostAuthorizePredicate,
  target?: object,
  propertyKey?: string | symbol,
): (...args: unknown[]) => unknown {
  const isAsync = isAsyncMethod(original, target, propertyKey);
  const isPredicate = typeof check === "function";

  const checkResult = isPredicate
    ? (instance: unknown, resolved: unknown, args: unknown[]): unknown => {
        const ability = getAuthAbility();
        return resolvePredicateAuthorization(
          check({ ability, instance }, resolved, ...args),
          () => resolved,
        );
      }
    : (_instance: unknown, resolved: unknown): unknown => {
        if (resolved === null || resolved === undefined) {
          return resolved;
        }
        if (typeof resolved !== "object" || Array.isArray(resolved)) {
          throw new ForbiddenException(
            "Shorthand @PostAuthorize requires an entity object result; use a predicate for arrays or scalar values",
          );
        }
        const proto = Object.getPrototypeOf(resolved) as object | null;
        if (
          (proto === Object.prototype || proto === null) &&
          !("__caslSubjectType__" in resolved)
        ) {
          throw new ForbiddenException(
            "Shorthand @PostAuthorize requires a typed entity instance or CASL subject; use a predicate for plain objects",
          );
        }
        authorize(check, resolved as Subject);
        return resolved;
      };

  const wrapped = function (this: unknown, ...args: unknown[]): unknown {
    // Fail closed synchronously before executing the wrapped method.
    try {
      getAuthAbility();
    } catch (error) {
      return rejectOrThrow(isAsync, error);
    }

    const result = original.apply(this, args);
    if (isPromise(result)) {
      return result.then((resolved) => checkResult(this, resolved, args));
    }
    if (isObservable(result)) {
      return isPredicate
        ? result.pipe(
            concatMap((resolved) => {
              const checked = checkResult(this, resolved, args);
              return isPromise(checked) ? from(checked) : of(checked);
            }),
          )
        : result.pipe(map((resolved) => checkResult(this, resolved, args)));
    }
    try {
      return checkResult(this, result, args);
    } catch (error) {
      return rejectOrThrow(isAsync, error);
    }
  };

  copyMethodMetadata(original, wrapped);
  return wrapped;
}
