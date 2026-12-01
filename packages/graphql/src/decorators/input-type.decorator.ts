import {
  InputType as NestInputType,
  type InputTypeOptions,
} from "@nestjs/graphql";

import type { AbstractClassConstructor } from "../types/abstract-class-constructor.type.js";
import { bridgeIntermediateAncestors } from "../utils/bridge-intermediate-ancestors.util.js";

/**
 * Marks a class as a GraphQL input type and bridges inheritance across
 * intermediate classes (such as DTO mixins) that are not decorated with
 * `@InputType({ isAbstract: true })`.
 * @param options - Optional GraphQL input type options.
 * @returns A class decorator registering the GraphQL input type.
 */
export function InputType(options?: InputTypeOptions): ClassDecorator;

/**
 * Marks a class as a named GraphQL input type and bridges inheritance across
 * intermediate mixin classes.
 * @param name - Explicit GraphQL schema type name.
 * @param options - Optional GraphQL input type options.
 * @returns A class decorator registering the GraphQL input type.
 */
export function InputType(
  name: string,
  options?: InputTypeOptions,
): ClassDecorator;

/**
 * Marks a class as a GraphQL input type and bridges inheritance across
 * intermediate mixin classes.
 * @param nameOrOptions - Optional schema type name or options object.
 * @param inputTypeOptions - Optional options object when `name` is provided.
 * @returns A class decorator registering the GraphQL input type.
 */
export function InputType(
  nameOrOptions?: string | InputTypeOptions,
  inputTypeOptions?: InputTypeOptions,
): ClassDecorator {
  const nestDecorator: ClassDecorator =
    typeof nameOrOptions === "string"
      ? NestInputType(nameOrOptions, inputTypeOptions)
      : nameOrOptions === undefined
        ? NestInputType()
        : NestInputType(nameOrOptions);

  return (target) => {
    bridgeIntermediateAncestors(
      target as unknown as AbstractClassConstructor,
      "input",
    );
    nestDecorator(target);
  };
}
