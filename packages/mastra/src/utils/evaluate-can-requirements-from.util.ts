import { can } from "@nest-boot/auth";

import type { CanMetadataEntry } from "../interfaces/can-metadata-entry.interface.js";
import type { CanAuthorizedSubject } from "../types/can-authorized-subject.type.js";
import { isPermissionDenialError } from "./is-permission-denial-error.util.js";
import { isPromiseLike } from "./is-promise-like.util.js";

/**
 * Evaluates remaining `@Can(...)` requirements starting at `startIndex`, staying
 * synchronous unless a `subjectCallback` returns a Promise-like value.
 * @param effectiveTarget - Unwrapped primitive instance
 * @param requirements - Class-level `@Can` metadata list
 * @param startIndex - Index of first requirement to evaluate
 * @param options - Discovery call options
 * @returns `boolean` when synchronous, or `Promise<boolean>` when an async callback is encountered
 */
export function evaluateCanRequirementsFrom(
  effectiveTarget: object,
  requirements: CanMetadataEntry[],
  startIndex: number,
  options: unknown,
): boolean | Promise<boolean> {
  for (let i = startIndex; i < requirements.length; i++) {
    const requirement = requirements[i];
    if (typeof requirement.subjectCallback === "function") {
      let maybeSubject: CanAuthorizedSubject | Promise<CanAuthorizedSubject>;
      try {
        maybeSubject = requirement.subjectCallback(
          effectiveTarget,
          options ?? {},
        );
      } catch (error) {
        if (isPermissionDenialError(error)) {
          return false;
        }
        throw error;
      }

      if (isPromiseLike<CanAuthorizedSubject>(maybeSubject)) {
        return Promise.resolve(maybeSubject).then(
          (subject) => {
            if (subject === undefined || !can(requirement.action, subject)) {
              return false;
            }
            return evaluateCanRequirementsFrom(
              effectiveTarget,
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

      if (
        maybeSubject === undefined ||
        !can(requirement.action, maybeSubject)
      ) {
        return false;
      }
      continue;
    }

    if (
      requirement.subject === undefined ||
      !can(requirement.action, requirement.subject)
    ) {
      return false;
    }
  }

  return true;
}
