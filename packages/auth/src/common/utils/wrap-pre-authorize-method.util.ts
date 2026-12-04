import "reflect-metadata";

import { ForbiddenException } from "@nestjs/common";

import { PRE_AUTHORIZE_METADATA } from "../constants/pre-authorize.constants.js";
import type { PreAuthorizeMetadata } from "../types/pre-authorize-metadata.type.js";
import { authorize } from "./authorize.util.js";
import { copyMethodMetadata } from "./copy-method-metadata.util.js";
import { getAuthAbility } from "./get-auth-ability.util.js";
import { isAsyncMethod } from "./is-async-method.util.js";
import { isPromiseLike } from "./is-promise-like.util.js";

/**
 * Wraps a method function with a synchronous fast-path `@PreAuthorize` check
 * while preserving the method name, existing Reflect metadata, `async` rejection semantics,
 * and stacked requirements.
 * @param original - Original method implementation.
 * @param requirement - Shorthand or predicate authorization requirement.
 * @returns Wrapped method function.
 */
export function wrapPreAuthorizeMethod(
  original: (...args: unknown[]) => unknown,
  requirement: PreAuthorizeMetadata,
): (...args: unknown[]) => unknown {
  const isAsync = isAsyncMethod(original);
  let wrapped: (this: unknown, ...args: unknown[]) => unknown;

  if (requirement.predicate) {
    const { predicate } = requirement;
    wrapped = function (this: unknown, ...args: unknown[]): unknown {
      let allowed: boolean | PromiseLike<boolean>;
      try {
        const ability = getAuthAbility();
        allowed = predicate.call(this, ability, ...args);
      } catch (error) {
        if (isAsync) {
          return Promise.reject(
            error instanceof Error ? error : new Error(String(error)),
          );
        }
        throw error;
      }

      if (isPromiseLike<boolean>(allowed)) {
        return Promise.resolve(allowed).then((result) => {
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
        authorize(action, subject, field);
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

  const existing = Reflect.getMetadata(PRE_AUTHORIZE_METADATA, wrapped) as
    | PreAuthorizeMetadata[]
    | undefined;
  Reflect.defineMetadata(
    PRE_AUTHORIZE_METADATA,
    [...(existing ?? []), requirement],
    wrapped,
  );

  return wrapped;
}
