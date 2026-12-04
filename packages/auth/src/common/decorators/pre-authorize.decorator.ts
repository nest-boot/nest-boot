import { PRE_AUTHORIZE_METADATA } from "../constants/pre-authorize.constants.js";
import type { AuthPredicateContext } from "../interfaces/auth-predicate-context.interface.js";
import type { AuthAction } from "../types/auth-action.type.js";
import type { AuthField } from "../types/auth-field.type.js";
import type { AuthSubject } from "../types/auth-subject.type.js";
import type { PreAuthorizeMetadata } from "../types/pre-authorize-metadata.type.js";
import type { PreAuthorizePredicate } from "../types/pre-authorize-predicate.type.js";
import { isSubjectType } from "../utils/is-subject-type.util.js";
import { wrapClassPreAuthorize } from "../utils/wrap-class-pre-authorize.util.js";
import { wrapPreAuthorizeMethod } from "../utils/wrap-pre-authorize-method.util.js";

/**
 * Authorizes a method or class before execution using a static CASL action, subject, and optional field.
 * Runs synchronously with zero extra microtasks so DataLoader batching is preserved.
 * @param action - Permission action to check.
 * @param subject - Entity class or subject name to authorize.
 * @param field - Optional field name to inspect.
 * @returns Method and class decorator enforcing the authorization rule.
 */
export function PreAuthorize(
  action: AuthAction,
  subject: AuthSubject,
  field?: AuthField,
): MethodDecorator & ClassDecorator;

/**
 * Authorizes a method or class before execution using a synchronous or asynchronous predicate.
 * Runs synchronously when the predicate returns a boolean and switches to a Promise only for async predicates.
 * Asynchronous predicates require a promise-returning method.
 * @param predicate - Callback receiving `{ ability, instance }` and method arguments.
 * @returns Method and class decorator enforcing the predicate.
 */
export function PreAuthorize<
  TArgs extends unknown[] = [],
  TInstance = unknown,
  TReturn extends boolean | Promise<boolean> = boolean | Promise<boolean>,
>(
  predicate: (
    context: AuthPredicateContext<TInstance>,
    ...args: TArgs
  ) => TReturn,
): {
  <
    T extends (
      this: NoInfer<TInstance>,
      ...args: [...TArgs, ...any[]]
    ) => [TReturn] extends [boolean] ? unknown : Promise<unknown>,
  >(
    target: NoInfer<TInstance>,
    propertyKey: string | symbol,
    descriptor: Parameters<T> extends [...TArgs, ...unknown[]]
      ? TypedPropertyDescriptor<T>
      : never,
  ): TypedPropertyDescriptor<T>;
  <TClass extends abstract new (...args: never[]) => NoInfer<TInstance>>(
    target: TClass,
  ): TClass;
};

/**
 * Authorizes a method or class before execution using a static subject check or custom predicate.
 * @param actionOrPredicate - Static permission action or authorization predicate.
 * @param subject - Entity class or subject name when using the shorthand overload.
 * @param field - Optional field name when using the shorthand overload.
 * @returns Method and class decorator enforcing the authorization rule.
 */
export function PreAuthorize(
  actionOrPredicate: AuthAction | PreAuthorizePredicate<any[], any>,
  subject?: AuthSubject,
  field?: AuthField,
): (
  target: object,
  propertyKey?: string | symbol,
  descriptor?: PropertyDescriptor,
) => PropertyDescriptor | object {
  let requirement: PreAuthorizeMetadata;

  if (typeof actionOrPredicate === "function") {
    requirement = {
      predicate: actionOrPredicate as PreAuthorizePredicate,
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

  const decorator = (
    target: object,
    _propertyKey?: string | symbol,
    descriptor?: PropertyDescriptor,
  ): PropertyDescriptor | object => {
    if (descriptor === undefined) {
      if (typeof target === "function") {
        wrapClassPreAuthorize(
          target as abstract new (...args: never[]) => unknown,
          requirement,
        );
      }
      return target;
    }

    if (typeof descriptor.value !== "function") {
      throw new TypeError("@PreAuthorize can only be applied to methods.");
    }

    descriptor.value = wrapPreAuthorizeMethod(
      descriptor.value as (...args: unknown[]) => unknown,
      requirement,
    );
    return descriptor;
  };

  (decorator as { KEY?: typeof PRE_AUTHORIZE_METADATA }).KEY =
    PRE_AUTHORIZE_METADATA;
  return decorator;
}
