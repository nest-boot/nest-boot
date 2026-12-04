import "reflect-metadata";

import { ForbiddenException } from "@nestjs/common";

import { PRE_AUTHORIZE_METADATA } from "../constants/pre-authorize.constants.js";
import type { PreAuthorizeMetadata } from "../types/pre-authorize-metadata.type.js";
import { copyMethodMetadata } from "./copy-method-metadata.util.js";
import { getAuthAbility } from "./get-auth-ability.util.js";
import { isPromiseLike } from "./is-promise-like.util.js";

/**
 * Wraps a method function with a synchronous fast-path `@PreAuthorize` check
 * while preserving the method name, existing Reflect metadata, and stacked requirements.
 * @param original - Original method implementation.
 * @param requirement - Shorthand or predicate authorization requirement.
 * @returns Wrapped method function.
 */
export function wrapPreAuthorizeMethod(
  original: (...args: unknown[]) => unknown,
  requirement: PreAuthorizeMetadata,
): (...args: unknown[]) => unknown {
  let wrapped: (this: unknown, ...args: unknown[]) => unknown;

  if (requirement.predicate) {
    const { predicate } = requirement;
    wrapped = function (this: unknown, ...args: unknown[]): unknown {
      const ability = getAuthAbility();
      const allowed = predicate.call(this, ability, ...args);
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
        throw new ForbiddenException(
          "You are not allowed to access this resource",
        );
      }
      return original.apply(this, args);
    };
  } else {
    const { action, subject, field } = requirement;
    wrapped = function (this: unknown, ...args: unknown[]): unknown {
      getAuthAbility().authorize(action, subject, field);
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
