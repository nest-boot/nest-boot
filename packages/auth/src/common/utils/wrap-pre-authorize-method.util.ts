import { isPromise } from "node:util/types";

import { ForbiddenException } from "@nestjs/common";

import type { PreAuthorizeRequirement } from "../types/pre-authorize-requirement.type.js";
import { authorize } from "./authorize.util.js";
import { copyMethodMetadata } from "./copy-method-metadata.util.js";
import { getAuthAbility } from "./get-auth-ability.util.js";
import { isAsyncMethod } from "./is-async-method.util.js";

/**
 * Wraps a method function with a synchronous fast-path `@PreAuthorize` check
 * while preserving the method name, existing Reflect metadata, and Promise rejection semantics.
 * @param original - Original method implementation.
 * @param requirement - Shorthand or predicate authorization requirement.
 * @param target - Prototype or class target owning the method.
 * @param propertyKey - Method property key.
 * @returns Wrapped method function.
 */
export function wrapPreAuthorizeMethod(
  original: (...args: unknown[]) => unknown,
  requirement: PreAuthorizeRequirement,
  target?: object,
  propertyKey?: string | symbol,
): (...args: unknown[]) => unknown {
  const isAsync = isAsyncMethod(original, target, propertyKey);
  let wrapped: (this: unknown, ...args: unknown[]) => unknown;

  if (requirement.predicate) {
    const { predicate } = requirement;
    wrapped = function (this: unknown, ...args: unknown[]): unknown {
      let allowed: boolean | Promise<boolean>;
      try {
        const ability = getAuthAbility();
        allowed = predicate({ ability, instance: this }, ...args);
      } catch (error) {
        if (isAsync) {
          return Promise.reject(
            error instanceof Error ? error : new Error(String(error)),
          );
        }
        throw error;
      }

      if (isPromise(allowed)) {
        return allowed.then((result) => {
          // Ensure the active ability was not revoked while the async predicate was pending.
          getAuthAbility();
          if (!result) {
            throw new ForbiddenException(
              "You are not allowed to access this resource",
            );
          }
          return original.apply(this, args);
        });
      }
      if (!allowed) {
        const error = new ForbiddenException(
          "You are not allowed to access this resource",
        );
        if (isAsync) {
          return Promise.reject(error);
        }
        throw error;
      }
      return original.apply(this, args);
    };
  } else {
    const { action, subject, field } = requirement;
    wrapped = function (this: unknown, ...args: unknown[]): unknown {
      try {
        if (field === undefined) {
          authorize(action, subject);
        } else {
          authorize(action, subject, field);
        }
      } catch (error) {
        if (isAsync) {
          return Promise.reject(
            error instanceof Error ? error : new Error(String(error)),
          );
        }
        throw error;
      }
      return original.apply(this, args);
    };
  }

  copyMethodMetadata(original, wrapped);

  return wrapped;
}
