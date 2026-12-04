import type { Observable } from "rxjs";

import type { AuthPredicateContext } from "../interfaces/auth-predicate-context.interface.js";
import type { AuthAction } from "../types/auth-action.type.js";
import type { PostAuthorizePredicate } from "../types/post-authorize-predicate.type.js";
import type { PostAuthorizeRequirement } from "../types/post-authorize-requirement.type.js";
import { wrapPostAuthorizeMethod } from "../utils/wrap-post-authorize-method.util.js";

type UnwrappedPostAuthorizeReturn<TReturn> =
  TReturn extends Promise<infer TValue>
    ? TValue
    : TReturn extends Observable<infer TValue>
      ? TValue
      : TReturn;

type InvalidPostAuthorizeEntity<T> = T extends null | undefined
  ? never
  : T extends readonly unknown[] | ((...args: never[]) => unknown)
    ? T
    : T extends object
      ? never
      : T;

/**
 * Authorizes a non-nullish entity return value after execution using its CASL subject type.
 * Invokes the underlying method synchronously to preserve DataLoader batching, supports
 * Promise and RxJS Observable return values, and passes `null` / `undefined` results
 * through without throwing ForbiddenException.
 * Only use on read-only operations: writes committed inside the method will not roll back on denial.
 * @param action - Permission action to check on the returned entity.
 * @returns Method decorator enforcing post-execution entity authorization.
 */
export function PostAuthorize(
  action: AuthAction,
): <T extends (...args: any[]) => unknown>(
  target: object,
  propertyKey: string | symbol,
  descriptor: [
    InvalidPostAuthorizeEntity<UnwrappedPostAuthorizeReturn<ReturnType<T>>>,
  ] extends [never]
    ? TypedPropertyDescriptor<T>
    : never,
) => TypedPropertyDescriptor<T>;

/**
 * Authorizes a method return value using a synchronous or asynchronous predicate.
 * Invokes the underlying method synchronously to preserve DataLoader batching.
 * Asynchronous predicates require a promise- or observable-returning method.
 * Only use on read-only operations: writes committed inside the method will not roll back on denial.
 * @param predicate - Callback receiving `{ ability, instance }`, the resolved result, and method arguments.
 * @returns Method decorator enforcing the post-execution predicate.
 */
export function PostAuthorize<
  TResult,
  TArgs extends unknown[] = [],
  TInstance = unknown,
  TReturn extends boolean | Promise<boolean> = boolean | Promise<boolean>,
>(
  predicate: (
    context: AuthPredicateContext<TInstance>,
    result: TResult,
    ...args: TArgs
  ) => TReturn,
): <
  T extends (
    this: NoInfer<TInstance>,
    ...args: [...TArgs, ...any[]]
  ) => [TReturn] extends [boolean]
    ? TResult | Promise<TResult> | Observable<TResult>
    : Promise<TResult> | Observable<TResult>,
>(
  target: NoInfer<TInstance>,
  propertyKey: string | symbol,
  descriptor: Parameters<T> extends [...TArgs, ...unknown[]]
    ? TypedPropertyDescriptor<T>
    : never,
) => TypedPropertyDescriptor<T>;

/**
 * Authorizes a method return value after execution using an entity action shorthand or custom predicate.
 * @param actionOrPredicate - Static permission action or authorization predicate.
 * @returns Method decorator enforcing post-execution authorization.
 */
export function PostAuthorize(
  actionOrPredicate: AuthAction | PostAuthorizePredicate<any, any[], any>,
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
    if (
      typeof actionOrPredicate !== "string" ||
      actionOrPredicate.length === 0
    ) {
      throw new TypeError("Permission action is required.");
    }
    requirement = { action: actionOrPredicate };
  }

  return (
    target: object,
    propertyKey: string | symbol,
    descriptor: PropertyDescriptor,
  ): PropertyDescriptor => {
    if (!descriptor || typeof descriptor.value !== "function") {
      throw new TypeError("@PostAuthorize can only be applied to methods.");
    }

    descriptor.value = wrapPostAuthorizeMethod(
      descriptor.value as (...args: unknown[]) => unknown,
      requirement,
      target,
      propertyKey,
    );
    return descriptor;
  };
}
