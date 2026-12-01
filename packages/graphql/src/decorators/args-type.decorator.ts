import type { Type } from "@nestjs/common";
import {
  ArgsType as NestArgsType,
  type ArgsTypeOptions,
  TypeMetadataStorage,
} from "@nestjs/graphql";

import { bridgedKinds, fieldHostClasses } from "../constants/type.constants.js";
import type { AbstractClassConstructor } from "../types/abstract-class-constructor.type.js";
import { getExplicitClassType } from "../utils/get-explicit-class-type.util.js";
import { markBridged } from "../utils/mark-bridged.util.js";

const CLASS_TYPE_ARGS = "args";

/**
 * Marks a class as a GraphQL args type and registers any unannotated ancestor
 * classes carrying `@Field()` metadata (such as field-only mixins) as
 * `@ArgsType()` so `@nestjs/graphql` collects their fields.
 * @param options - Optional GraphQL args type options.
 * @returns A class decorator registering the GraphQL args type.
 */
export function ArgsType(options?: ArgsTypeOptions): ClassDecorator;

/**
 * Marks a class as a named GraphQL args type and registers any unannotated
 * ancestor classes carrying `@Field()` metadata as `@ArgsType()`.
 * @param name - Explicit metadata type name.
 * @param options - Optional GraphQL args type options.
 * @returns A class decorator registering the GraphQL args type.
 */
export function ArgsType(
  name: string,
  options?: ArgsTypeOptions,
): ClassDecorator;

/**
 * Marks a class as a GraphQL args type and registers any unannotated ancestor
 * classes carrying `@Field()` metadata as `@ArgsType()`.
 * @param nameOrOptions - Optional metadata type name or options object.
 * @param argsTypeOptions - Optional options object when `name` is provided.
 * @returns A class decorator registering the GraphQL args type.
 */
export function ArgsType(
  nameOrOptions?: string | ArgsTypeOptions,
  argsTypeOptions?: ArgsTypeOptions,
): ClassDecorator {
  const nestDecorator: ClassDecorator =
    typeof nameOrOptions === "string"
      ? NestArgsType(nameOrOptions, argsTypeOptions)
      : nameOrOptions === undefined
        ? NestArgsType()
        : NestArgsType(nameOrOptions);

  return (target) => {
    let current: unknown = Object.getPrototypeOf(target);
    while (
      typeof current === "function" &&
      current !== Function.prototype &&
      current !== Object.prototype
    ) {
      const ancestor = current as AbstractClassConstructor;
      const explicitType = getExplicitClassType(ancestor);
      if (explicitType && explicitType !== CLASS_TYPE_ARGS) {
        break;
      }
      if (
        !explicitType &&
        fieldHostClasses.has(ancestor) &&
        !bridgedKinds.get(ancestor)?.has("args") &&
        !TypeMetadataStorage.getArgumentsMetadataByTarget(
          ancestor as Type<unknown>,
        )
      ) {
        markBridged(ancestor, "args");
        NestArgsType()(ancestor);
      }
      current = Object.getPrototypeOf(current);
    }

    nestDecorator(target);
  };
}
