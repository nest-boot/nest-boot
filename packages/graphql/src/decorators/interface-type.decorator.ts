import {
  InterfaceType as NestInterfaceType,
  type InterfaceTypeOptions,
} from "@nestjs/graphql";

import type { AbstractClassConstructor } from "../types/abstract-class-constructor.type.js";
import { bridgeIntermediateAncestors } from "../utils/bridge-intermediate-ancestors.util.js";

/**
 * Marks a class as a GraphQL interface type and bridges inheritance across
 * intermediate classes (such as mixins) that are not decorated with
 * `@InterfaceType({ isAbstract: true })`.
 * @param options - Optional GraphQL interface type options.
 * @returns A class decorator registering the GraphQL interface type.
 */
export function InterfaceType(options?: InterfaceTypeOptions): ClassDecorator;

/**
 * Marks a class as a named GraphQL interface type and bridges inheritance
 * across intermediate mixin classes.
 * @param name - Explicit GraphQL schema type name.
 * @param options - Optional GraphQL interface type options.
 * @returns A class decorator registering the GraphQL interface type.
 */
export function InterfaceType(
  name: string,
  options?: InterfaceTypeOptions,
): ClassDecorator;

/**
 * Marks a class as a GraphQL interface type and bridges inheritance across
 * intermediate mixin classes.
 * @param nameOrOptions - Optional schema type name or options object.
 * @param interfaceTypeOptions - Optional options object when `name` is provided.
 * @returns A class decorator registering the GraphQL interface type.
 */
export function InterfaceType(
  nameOrOptions?: string | InterfaceTypeOptions,
  interfaceTypeOptions?: InterfaceTypeOptions,
): ClassDecorator {
  const nestDecorator: ClassDecorator =
    typeof nameOrOptions === "string"
      ? NestInterfaceType(nameOrOptions, interfaceTypeOptions)
      : nameOrOptions === undefined
        ? NestInterfaceType()
        : NestInterfaceType(nameOrOptions);

  return (target) => {
    bridgeIntermediateAncestors(
      target as unknown as AbstractClassConstructor,
      "interface",
    );
    nestDecorator(target);
  };
}
