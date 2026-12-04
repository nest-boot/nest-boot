import { ForbiddenException } from "@nestjs/common";
import { from, isObservable, map, mergeMap, type Observable, of } from "rxjs";

import type { AuthAction } from "../types/auth-action.type.js";
import type { AuthField } from "../types/auth-field.type.js";
import type { AuthSubject } from "../types/auth-subject.type.js";
import type { PostAuthorizePredicate } from "../types/post-authorize-predicate.type.js";
import { copyMethodMetadata } from "../utils/copy-method-metadata.util.js";
import { getAuthAbility } from "../utils/get-auth-ability.util.js";
import { isPromiseLike } from "../utils/is-promise-like.util.js";
import { isSubjectType } from "../utils/is-subject-type.util.js";
import { wrapPostAuthorizeSubject } from "../utils/wrap-post-authorize-subject.util.js";

/**
 * Authorizes a non-nullish method return value against a CASL subject type after execution.
 * Invokes the underlying method synchronously to preserve DataLoader batching, supports
 * Promise and RxJS Observable return values, and passes `null` / `undefined` results
 * through without throwing ForbiddenException.
 * @param action - Permission action to check.
 * @param subject - Entity class or subject name used to classify the returned object.
 * @param field - Optional field name to inspect.
 * @returns Method decorator enforcing post-execution entity authorization.
 */
export function PostAuthorize(
  action: AuthAction,
  subject: AuthSubject,
  field?: AuthField,
): MethodDecorator;

/**
 * Authorizes a method return value using a synchronous or asynchronous predicate.
 * Invokes the underlying method synchronously to preserve DataLoader batching.
 * Asynchronous predicates require a promise- or observable-returning method.
 * @param predicate - Callback receiving the active `AuthAbility`, resolved result, and method arguments.
 * @returns Method decorator enforcing the post-execution predicate.
 */
export function PostAuthorize<
  TResult,
  TArgs extends unknown[] = [],
  TThis = unknown,
  TReturn extends boolean | PromiseLike<boolean> =
    | boolean
    | PromiseLike<boolean>,
>(
  predicate: (
    this: TThis,
    ability: Parameters<PostAuthorizePredicate>[0],
    result: TResult,
    ...args: TArgs
  ) => TReturn,
): <
  T extends (
    this: NoInfer<TThis>,
    ...args: [...TArgs, ...any[]]
  ) => [TReturn] extends [boolean]
    ? TResult | PromiseLike<TResult> | Observable<TResult>
    : PromiseLike<TResult> | Observable<TResult>,
>(
  target: NoInfer<TThis>,
  propertyKey: string | symbol,
  descriptor: Parameters<T> extends [...TArgs, ...unknown[]]
    ? TypedPropertyDescriptor<T>
    : never,
) => TypedPropertyDescriptor<T>;

/**
 * Authorizes a method return value after execution using a static subject check or custom predicate.
 * @param actionOrPredicate - Static permission action or authorization predicate.
 * @param subject - Entity class or subject name when using the shorthand overload.
 * @param field - Optional field name when using the shorthand overload.
 * @returns Method decorator enforcing post-execution authorization.
 */
export function PostAuthorize(
  actionOrPredicate: AuthAction | PostAuthorizePredicate<any, any[], any>,
  subject?: AuthSubject,
  field?: AuthField,
): (
  target: object,
  propertyKey: string | symbol,
  descriptor: PropertyDescriptor,
) => PropertyDescriptor {
  const isPredicate = typeof actionOrPredicate === "function";
  let targetSubject: AuthSubject | undefined;
  if (!isPredicate) {
    if (!isSubjectType(subject)) {
      throw new TypeError("Permission subject type is required.");
    }
    targetSubject = subject;
  }

  return (
    _target: object,
    _propertyKey: string | symbol,
    descriptor: PropertyDescriptor,
  ): PropertyDescriptor => {
    if (typeof descriptor.value !== "function") {
      throw new TypeError("@PostAuthorize can only be applied to methods.");
    }

    const original = descriptor.value as (...args: unknown[]) => unknown;
    let wrapped: (this: unknown, ...args: unknown[]) => unknown;

    if (isPredicate) {
      const predicate = actionOrPredicate as PostAuthorizePredicate;
      const checkResult = (
        self: unknown,
        resolved: unknown,
        args: unknown[],
      ): unknown => {
        const ability = getAuthAbility();
        const allowed = predicate.call(self, ability, resolved, ...args);
        if (isPromiseLike<boolean>(allowed)) {
          return Promise.resolve(allowed).then((ok) => {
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
        getAuthAbility();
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
    } else if (targetSubject !== undefined) {
      const action = actionOrPredicate;
      const subjectType = targetSubject;
      const checkEntity = (resolved: unknown): unknown => {
        if (resolved === null || resolved === undefined) {
          return resolved;
        }
        getAuthAbility().authorize(
          action,
          wrapPostAuthorizeSubject(subjectType, resolved),
          field,
        );
        return resolved;
      };

      wrapped = function (this: unknown, ...args: unknown[]): unknown {
        // Fail closed synchronously before executing the wrapped method.
        getAuthAbility();
        const result = original.apply(this, args);
        if (isPromiseLike(result)) {
          return Promise.resolve(result).then(checkEntity);
        }
        if (isObservable(result)) {
          return result.pipe(map(checkEntity));
        }
        return checkEntity(result);
      };
    } else {
      throw new TypeError("Permission subject type is required.");
    }

    copyMethodMetadata(original, wrapped);
    descriptor.value = wrapped;
    return descriptor;
  };
}
