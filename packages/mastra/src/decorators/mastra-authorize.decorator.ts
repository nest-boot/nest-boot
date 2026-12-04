import "reflect-metadata";

import type { AuthAction, AuthField, AuthSubject } from "@nest-boot/auth";

import { MASTRA_AUTHORIZE_METADATA } from "../constants/mastra-authorize.constants.js";
import type { MastraAuthorizeMetadata } from "../types/mastra-authorize-metadata.type.js";
import type { MastraAuthorizePredicate } from "../types/mastra-authorize-predicate.type.js";

const CLASS_CONSTRUCTOR_PATTERN = /^class(?:\s|\{)/;

/**
 * Declares a static CASL permission requirement for discovering a Mastra tool, sub-agent, or workflow.
 * @param action - Permission action to check.
 * @param subject - Entity class or subject name to authorize.
 * @param field - Optional field name to inspect.
 * @returns Class decorator attaching Mastra discovery authorization metadata.
 */
export function MastraAuthorize(
  action: AuthAction,
  subject: AuthSubject,
  field?: AuthField,
): <TClass extends abstract new (...args: never[]) => unknown>(
  target: TClass,
) => TClass;

/**
 * Declares a synchronous or asynchronous predicate for discovering a Mastra tool, sub-agent, or workflow.
 * @param predicate - Callback receiving `{ ability, instance }` and discovery options.
 * @returns Class decorator attaching Mastra discovery authorization metadata.
 */
export function MastraAuthorize<TInstance = unknown>(
  predicate: MastraAuthorizePredicate<TInstance>,
): <TClass extends abstract new (...args: never[]) => NoInfer<TInstance>>(
  target: TClass,
) => TClass;

/**
 * Declares an authorization requirement for discovering a Mastra tool, sub-agent, or workflow.
 * Requirements are stored in top-to-bottom declaration order.
 * @param actionOrPredicate - Static permission action or discovery authorization predicate.
 * @param subject - Entity class or subject name when using the shorthand overload.
 * @param field - Optional field name when using the shorthand overload.
 * @returns Class decorator attaching Mastra discovery authorization metadata.
 */
export function MastraAuthorize(
  actionOrPredicate: AuthAction | MastraAuthorizePredicate<any>,
  subject?: AuthSubject,
  field?: AuthField,
): <TClass extends abstract new (...args: never[]) => unknown>(
  target: TClass,
) => TClass {
  let requirement: MastraAuthorizeMetadata;

  if (typeof actionOrPredicate === "function") {
    requirement = {
      predicate: actionOrPredicate as MastraAuthorizePredicate,
    };
  } else {
    if (
      typeof actionOrPredicate !== "string" ||
      actionOrPredicate.length === 0
    ) {
      throw new TypeError("Permission action is required.");
    }
    const isValidSubject =
      (typeof subject === "string" && subject.length > 0) ||
      (typeof subject === "function" &&
        CLASS_CONSTRUCTOR_PATTERN.test(
          Function.prototype.toString.call(subject),
        ));
    if (!isValidSubject) {
      throw new TypeError("Permission subject type is required.");
    }
    requirement =
      field === undefined
        ? { action: actionOrPredicate, subject }
        : { action: actionOrPredicate, subject, field };
  }

  const decorator = <TClass extends abstract new (...args: never[]) => unknown>(
    target: TClass,
  ): TClass => {
    if (typeof target !== "function") {
      throw new TypeError("@MastraAuthorize can only be applied to classes.");
    }

    const existing = Reflect.getMetadata(MASTRA_AUTHORIZE_METADATA, target) as
      | MastraAuthorizeMetadata[]
      | undefined;
    Reflect.defineMetadata(
      MASTRA_AUTHORIZE_METADATA,
      [requirement, ...(existing ?? [])],
      target,
    );
    return target;
  };

  (decorator as { KEY?: typeof MASTRA_AUTHORIZE_METADATA }).KEY =
    MASTRA_AUTHORIZE_METADATA;
  return decorator;
}
