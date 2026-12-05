import { type CanActivate, type ExecutionContext } from "@nestjs/common";
import { GUARDS_METADATA } from "@nestjs/common/constants.js";

import type { AuthAction } from "../types/auth-action.type.js";
import type { AuthField } from "../types/auth-field.type.js";
import type { AuthSubject } from "../types/auth-subject.type.js";
import type { GuardAuthorizePredicate } from "../types/guard-authorize-predicate.type.js";
import { authorize } from "../utils/authorize.util.js";
import { getAuthAbility } from "../utils/get-auth-ability.util.js";
import { resolvePredicateAuthorization } from "../utils/resolve-predicate-authorization.util.js";
import { validateAuthorizeShorthand } from "../utils/validate-authorize-shorthand.util.js";

/**
 * Guard-level authorization decorator requiring a static CASL permission before a NestJS route or resolver executes.
 * Can be applied to Controller/Resolver classes or handler methods and stacked top-to-bottom (AND semantics).
 * Because NestJS `@UseGuards` appends metadata whereas `@GuardAuthorize` prepends for top-to-bottom order,
 * place `@GuardAuthorize` above `@UseGuards` when combining them on the same target to match declaration order.
 * @param action - Permission action to check.
 * @param subject - Resource type or subject name to authorize.
 * @param field - Optional field name to authorize.
 * @returns Class and method decorator applying the authorization guard.
 */
export function GuardAuthorize(
  action: AuthAction,
  subject: AuthSubject,
  field?: AuthField,
): ClassDecorator & MethodDecorator;

/**
 * Guard-level authorization decorator evaluating a sync or async predicate with the active {@link AuthAbility} and NestJS {@link ExecutionContext}.
 * Can be applied to Controller/Resolver classes or handler methods and stacked top-to-bottom (AND semantics).
 * Because NestJS `@UseGuards` appends metadata whereas `@GuardAuthorize` prepends for top-to-bottom order,
 * place `@GuardAuthorize` above `@UseGuards` when combining them on the same target to match declaration order.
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
  actionOrPredicate: AuthAction | GuardAuthorizePredicate,
  subject?: AuthSubject,
  field?: AuthField,
): ClassDecorator & MethodDecorator {
  let guard: CanActivate;

  if (typeof actionOrPredicate === "function") {
    guard = {
      canActivate(
        executionContext: ExecutionContext,
      ): boolean | Promise<boolean> {
        const ability = getAuthAbility();
        return resolvePredicateAuthorization(
          actionOrPredicate({ ability }, executionContext),
          () => true,
        );
      },
    };
  } else {
    const validated = validateAuthorizeShorthand(
      actionOrPredicate,
      subject,
      field,
    );
    guard = {
      canActivate(): boolean {
        if (validated.field === undefined) {
          authorize(validated.action, validated.subject);
        } else {
          authorize(validated.action, validated.subject, validated.field);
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
    const metadataTarget = descriptor ? descriptor.value : target;
    if (typeof metadataTarget !== "function") {
      throw new TypeError(
        "@GuardAuthorize can only be applied to classes or methods.",
      );
    }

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
