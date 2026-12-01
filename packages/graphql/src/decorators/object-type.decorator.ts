import {
  ObjectType as NestObjectType,
  type ObjectTypeOptions,
} from "@nestjs/graphql";

import type { AbstractClassConstructor } from "../types/abstract-class-constructor.type.js";
import { bridgeIntermediateAncestors } from "../utils/bridge-intermediate-ancestors.util.js";

/**
 * Marks a class as a GraphQL object type and bridges inheritance across
 * intermediate classes (such as entity mixins) that are not decorated with
 * `@ObjectType({ isAbstract: true })`.
 * @param options - Optional GraphQL object type options.
 * @returns A class decorator registering the GraphQL object type.
 */
export function ObjectType(options?: ObjectTypeOptions): ClassDecorator;

/**
 * Marks a class as a named GraphQL object type and bridges inheritance across
 * intermediate mixin classes.
 * @param name - Explicit GraphQL schema type name.
 * @param options - Optional GraphQL object type options.
 * @returns A class decorator registering the GraphQL object type.
 */
export function ObjectType(
  name: string,
  options?: ObjectTypeOptions,
): ClassDecorator;

/**
 * Marks a class as a GraphQL object type and bridges inheritance across
 * intermediate mixin classes.
 * @param nameOrOptions - Optional schema type name or options object.
 * @param objectTypeOptions - Optional options object when `name` is provided.
 * @returns A class decorator registering the GraphQL object type.
 */
export function ObjectType(
  nameOrOptions?: string | ObjectTypeOptions,
  objectTypeOptions?: ObjectTypeOptions,
): ClassDecorator {
  const nestDecorator: ClassDecorator =
    typeof nameOrOptions === "string"
      ? NestObjectType(nameOrOptions, objectTypeOptions)
      : nameOrOptions === undefined
        ? NestObjectType()
        : NestObjectType(nameOrOptions);

  return (target) => {
    bridgeIntermediateAncestors(
      target as unknown as AbstractClassConstructor,
      "object",
    );
    nestDecorator(target);
  };
}
