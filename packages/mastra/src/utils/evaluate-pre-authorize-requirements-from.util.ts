import {
  type AuthAbility,
  getAuthAbility,
  type PreAuthorizeMetadata,
} from "@nest-boot/auth";

import { isPermissionDenialError } from "./is-permission-denial-error.util.js";
import { isPromiseLike } from "./is-promise-like.util.js";

/**
 * Evaluates remaining `@PreAuthorize(...)` requirements starting at `startIndex`, staying
 * synchronous unless a `predicate` returns a Promise-like value.
 * Re-reads the active `AuthAbility` after any awaited predicate so identity changes take effect.
 * @param effectiveTarget - Unwrapped primitive instance
 * @param ability - Active `AuthAbility` for the current request context
 * @param requirements - Class-level `@PreAuthorize` metadata list
 * @param startIndex - Index of first requirement to evaluate
 * @param options - Discovery call options
 * @returns `boolean` when synchronous, or `Promise<boolean>` when an async predicate is encountered
 */
export function evaluatePreAuthorizeRequirementsFrom(
  effectiveTarget: object,
  ability: AuthAbility,
  requirements: PreAuthorizeMetadata[],
  startIndex: number,
  options: unknown,
): boolean | Promise<boolean> {
  for (let i = startIndex; i < requirements.length; i++) {
    const requirement = requirements[i];
    if (typeof requirement.predicate === "function") {
      let maybeAllowed: boolean | PromiseLike<boolean>;
      try {
        maybeAllowed = requirement.predicate.call(
          effectiveTarget,
          ability,
          options ?? {},
        );
      } catch (error) {
        if (isPermissionDenialError(error)) {
          return false;
        }
        throw error;
      }

      if (isPromiseLike<boolean>(maybeAllowed)) {
        return Promise.resolve(maybeAllowed).then(
          (allowed) => {
            if (!allowed) {
              return false;
            }
            let currentAbility: AuthAbility;
            try {
              currentAbility = getAuthAbility();
            } catch (error) {
              if (isPermissionDenialError(error)) {
                return false;
              }
              throw error;
            }
            return evaluatePreAuthorizeRequirementsFrom(
              effectiveTarget,
              currentAbility,
              requirements,
              i + 1,
              options,
            );
          },
          (error: unknown) => {
            if (isPermissionDenialError(error)) {
              return false;
            }
            throw error;
          },
        );
      }

      if (!maybeAllowed) {
        return false;
      }
      continue;
    }

    const allowed =
      requirement.subject !== undefined &&
      (requirement.field === undefined
        ? ability.can(requirement.action, requirement.subject)
        : ability.can(
            requirement.action,
            requirement.subject,
            requirement.field,
          ));
    if (!allowed) {
      return false;
    }
  }

  return true;
}
