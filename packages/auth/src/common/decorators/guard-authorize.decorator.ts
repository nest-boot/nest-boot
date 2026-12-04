import { isPromise } from "node:util/types";

import type { SubjectType } from "@casl/ability";
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
} from "@nestjs/common";
import { GUARDS_METADATA } from "@nestjs/common/constants.js";

import type { GuardAuthorizePredicate } from "../types/guard-authorize-predicate.type.js";
import { authorize } from "../utils/authorize.util.js";
import { getAuthAbility } from "../utils/get-auth-ability.util.js";
import { isSubjectType } from "../utils/is-subject-type.util.js";

/**
 * Guard-level authorization decorator requiring a static CASL permission before a NestJS route or resolver executes.
 * Can be applied to Controller/Resolver classes or handler methods and stacked top-to-bottom (AND semantics).
 * @param action - Permission action to check.
 * @param subject - Resource type or subject name to authorize.
 * @param field - Optional field name to authorize.
 * @returns Class and method decorator applying the authorization guard.
 */
export function GuardAuthorize(
  action: string,
  subject: SubjectType,
  field?: string,
): ClassDecorator & MethodDecorator;

/**
 * Guard-level authorization decorator evaluating a sync or async predicate with the active {@link AuthAbility} and NestJS {@link ExecutionContext}.
 * Can be applied to Controller/Resolver classes or handler methods and stacked top-to-bottom (AND semantics).
 * @param predicate - Sync or async predicate returning whether execution is permitted.
 * @returns Class and method decorator applying the authorization guard.
 */
export function GuardAuthorize(
  predicate: GuardAuthorizePredicate,
): ClassDecorator & MethodDecorator;

/**
 * Guard-level authorization decorator applying a self-contained NestJS guard that checks the prepared {@link AuthAbility}.
 * @param actionOrPredicate - Permission action or guard predicate function.
 * @param subject - Resource type or subject name when using shorthand form.
 * @param field - Optional field name when using shorthand form.
 * @returns Class and method decorator applying the authorization guard.
 */
export function GuardAuthorize(
  actionOrPredicate: string | GuardAuthorizePredicate,
  subject?: SubjectType,
  field?: string,
): ClassDecorator & MethodDecorator {
  let guard: CanActivate;

  if (typeof actionOrPredicate === "function") {
    guard = {
      canActivate(
        executionContext: ExecutionContext,
      ): boolean | Promise<boolean> {
        const ability = getAuthAbility();
        const allowed = actionOrPredicate({ ability }, executionContext);
        if (isPromise(allowed)) {
          return allowed.then((ok) => {
            // Ensure the active ability was not revoked while the async predicate was pending.
            getAuthAbility();
            if (!ok) {
              throw new ForbiddenException(
                "You are not allowed to access this resource",
              );
            }
            return true;
          });
        }
        if (!allowed) {
          throw new ForbiddenException(
            "You are not allowed to access this resource",
          );
        }
        return true;
      },
    };
  } else {
    if (
      typeof actionOrPredicate !== "string" ||
      actionOrPredicate.trim().length === 0
    ) {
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
    const targetSubject = subject;
    guard = {
      canActivate(): boolean {
        if (field === undefined) {
          authorize(actionOrPredicate, targetSubject);
        } else {
          authorize(actionOrPredicate, targetSubject, field);
        }
        return true;
      },
    };
  }

  const decorator = (
    target: object,
    _propertyKey?: string | symbol,
    descriptor?: TypedPropertyDescriptor<unknown>,
  ) => {
    const metadataTarget = descriptor ? (descriptor.value as object) : target;
    const existing =
      (Reflect.getMetadata(GUARDS_METADATA, metadataTarget) as
        | unknown[]
        | undefined) ?? [];
    // Prepend so stacked decorators execute top-to-bottom in declaration order.
    Reflect.defineMetadata(
      GUARDS_METADATA,
      [guard, ...existing],
      metadataTarget,
    );
    return descriptor ?? target;
  };

  return decorator as ClassDecorator & MethodDecorator;
}
