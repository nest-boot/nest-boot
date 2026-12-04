import type { Observable } from "rxjs";

import type { AuthAbility } from "../auth.ability.js";
import type { AuthAction } from "../types/auth-action.type.js";
import type { AuthField } from "../types/auth-field.type.js";
import type { AuthSubject } from "../types/auth-subject.type.js";
import type { PostAuthorizePredicate } from "../types/post-authorize-predicate.type.js";
import type { PostAuthorizeRequirement } from "../types/post-authorize-requirement.type.js";
import { isSubjectType } from "../utils/is-subject-type.util.js";
import { wrapPostAuthorizeMethod } from "../utils/wrap-post-authorize-method.util.js";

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
    ability: AuthAbility,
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
  let requirement: PostAuthorizeRequirement;

  if (typeof actionOrPredicate === "function") {
    requirement = {
      predicate: actionOrPredicate as PostAuthorizePredicate,
    };
  } else {
    if (!isSubjectType(subject)) {
      throw new TypeError("Permission subject type is required.");
    }
    requirement =
      field === undefined
        ? { action: actionOrPredicate, subject }
        : { action: actionOrPredicate, subject, field };
  }

  return (
    _target: object,
    _propertyKey: string | symbol,
    descriptor: PropertyDescriptor,
  ): PropertyDescriptor => {
    if (typeof descriptor.value !== "function") {
      throw new TypeError("@PostAuthorize can only be applied to methods.");
    }

    descriptor.value = wrapPostAuthorizeMethod(
      descriptor.value as (...args: unknown[]) => unknown,
      requirement,
    );
    return descriptor;
  };
}
