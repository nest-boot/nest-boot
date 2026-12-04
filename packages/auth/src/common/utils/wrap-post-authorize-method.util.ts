import { ForbiddenException } from "@nestjs/common";
import { from, isObservable, map, mergeMap, of } from "rxjs";

import type { PostAuthorizeRequirement } from "../types/post-authorize-requirement.type.js";
import { authorize } from "./authorize.util.js";
import { copyMethodMetadata } from "./copy-method-metadata.util.js";
import { getAuthAbility } from "./get-auth-ability.util.js";
import { isAsyncMethod } from "./is-async-method.util.js";
import { isPromiseLike } from "./is-promise-like.util.js";
import { wrapPostAuthorizeSubject } from "./wrap-post-authorize-subject.util.js";

/**
 * Wraps a method function with a `@PostAuthorize` check while invoking the underlying method
 * synchronously (preserving DataLoader batching), supporting Promise and RxJS Observable results,
 * and preserving the method name, `async` rejection semantics, and Reflect metadata.
 * @param original - Original method implementation.
 * @param requirement - Shorthand or predicate post-authorization requirement.
 * @returns Wrapped method function.
 */
export function wrapPostAuthorizeMethod(
  original: (...args: unknown[]) => unknown,
  requirement: PostAuthorizeRequirement,
): (...args: unknown[]) => unknown {
  const isAsync = isAsyncMethod(original);
  let wrapped: (this: unknown, ...args: unknown[]) => unknown;

  if (requirement.predicate) {
    const { predicate } = requirement;
    const checkResult = (
      self: unknown,
      resolved: unknown,
      args: unknown[],
    ): unknown => {
      const ability = getAuthAbility();
      const allowed = predicate.call(self, ability, resolved, ...args);
      if (isPromiseLike<boolean>(allowed)) {
        return Promise.resolve(allowed).then((ok) => {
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
      if (isPromiseLike(result)) {
        return Promise.resolve(result).then((resolved) =>
          checkResult(this, resolved, args),
        );
      }
      if (isObservable(result)) {
        return result.pipe(
          mergeMap((resolved) => {
            const checked = checkResult(this, resolved, args);
            return isPromiseLike(checked) ? from(checked) : of(checked);
          }),
        );
      }
      return checkResult(this, result, args);
    };
  } else {
    const { action, subject, field } = requirement;
    const checkEntity = (resolved: unknown): unknown => {
      if (resolved === null || resolved === undefined) {
        return resolved;
      }
      authorize(action, wrapPostAuthorizeSubject(subject, resolved), field);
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
      if (isPromiseLike(result)) {
        return Promise.resolve(result).then(checkEntity);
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
