import { isPromise } from "node:util/types";

import type { Subject } from "@casl/ability";
import { ForbiddenException } from "@nestjs/common";
import { concatMap, from, isObservable, map, of } from "rxjs";

import type { PostAuthorizeRequirement } from "../types/post-authorize-requirement.type.js";
import { authorize } from "./authorize.util.js";
import { copyMethodMetadata } from "./copy-method-metadata.util.js";
import { getAuthAbility } from "./get-auth-ability.util.js";
import { isAsyncMethod } from "./is-async-method.util.js";

/**
 * Wraps a method function with a `@PostAuthorize` check while invoking the underlying method
 * synchronously (preserving DataLoader batching), supporting Promise and RxJS Observable results,
 * and preserving the method name, Promise rejection semantics, and Reflect metadata.
 * @param original - Original method implementation.
 * @param requirement - Shorthand or predicate post-authorization requirement.
 * @param target - Prototype or class target owning the method.
 * @param propertyKey - Method property key.
 * @returns Wrapped method function.
 */
export function wrapPostAuthorizeMethod(
  original: (...args: unknown[]) => unknown,
  requirement: PostAuthorizeRequirement,
  target?: object,
  propertyKey?: string | symbol,
): (...args: unknown[]) => unknown {
  const isAsync = isAsyncMethod(original, target, propertyKey);
  let wrapped: (this: unknown, ...args: unknown[]) => unknown;

  if (requirement.predicate) {
    const { predicate } = requirement;
    const checkResult = (
      instance: unknown,
      resolved: unknown,
      args: unknown[],
    ): unknown => {
      const ability = getAuthAbility();
      const allowed = predicate({ ability, instance }, resolved, ...args);
      if (isPromise(allowed)) {
        return allowed.then((ok) => {
          // Ensure the active ability was not revoked while the async predicate was pending.
          getAuthAbility();
          if (!ok) {
            throw new ForbiddenException(
              "You are not allowed to access this resource",
            );
          }
          return resolved;
        });
      }
      if (!allowed) {
        throw new ForbiddenException(
          "You are not allowed to access this resource",
        );
      }
      return resolved;
    };

    wrapped = function (this: unknown, ...args: unknown[]): unknown {
      // Fail closed synchronously before executing the wrapped method.
      try {
        getAuthAbility();
      } catch (error) {
        if (isAsync) {
          return Promise.reject(
            error instanceof Error ? error : new Error(String(error)),
          );
        }
        throw error;
      }
      const result = original.apply(this, args);
      if (isPromise(result)) {
        return result.then((resolved) => checkResult(this, resolved, args));
      }
      if (isObservable(result)) {
        return result.pipe(
          concatMap((resolved) => {
            const checked = checkResult(this, resolved, args);
            return isPromise(checked) ? from(checked) : of(checked);
          }),
        );
      }
      return checkResult(this, result, args);
    };
  } else {
    const { action } = requirement;
    const checkEntity = (resolved: unknown): unknown => {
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
      authorize(action, resolved as Subject);
      return resolved;
    };

    wrapped = function (this: unknown, ...args: unknown[]): unknown {
      // Fail closed synchronously before executing the wrapped method.
      try {
        getAuthAbility();
      } catch (error) {
        if (isAsync) {
          return Promise.reject(
            error instanceof Error ? error : new Error(String(error)),
          );
        }
        throw error;
      }
      const result = original.apply(this, args);
      if (isPromise(result)) {
        return result.then(checkEntity);
      }
      if (isObservable(result)) {
        return result.pipe(map(checkEntity));
      }
      return checkEntity(result);
    };
  }

  copyMethodMetadata(original, wrapped);
  return wrapped;
}
