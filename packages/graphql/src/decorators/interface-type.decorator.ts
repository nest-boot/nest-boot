import { isString } from "@nestjs/common/utils/shared.utils.js";

import { ClassType } from "../enums/class-type.enum.js";
import type { InterfaceTypeOptions } from "../interfaces/interface-type-options.interface.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import { addClassTypeMetadata } from "../utils/add-class-type-metadata.util.js";

/**
 * Decorator that marks a class as a GraphQL interface type.
 * @param options Configuration for this declaration.
 * @returns Class decorator registering the interface.
 */
export function InterfaceType(options?: InterfaceTypeOptions): ClassDecorator;

/**
 * Decorator that marks a class as a GraphQL interface type.
 * @param name Name exposed in the schema.
 * @param options Configuration for this declaration.
 * @returns Class decorator registering the interface.
 */
export function InterfaceType(
  name: string,
  options?: InterfaceTypeOptions,
): ClassDecorator;

/**
 * Decorator that marks a class as a GraphQL interface type.
 * @param nameOrOptions Schema name or type options.
 * @param interfaceOptions Options for the interface.
 * @returns Class decorator registering the interface.
 */
export function InterfaceType(
  nameOrOptions?: string | InterfaceTypeOptions,
  interfaceOptions?: InterfaceTypeOptions,
): ClassDecorator {
  const [name, options = {}] = isString(nameOrOptions)
    ? [nameOrOptions, interfaceOptions]
    : [undefined, nameOrOptions];

  return (target) => {
    const metadata = {
      name: name ?? target.name,
      target,
      ...options,
      interfaces: options.implements,
    };
    // Resolver decorators need the name before a schema is built.
    Reflect.defineMetadata("graphql:interfaceDeclaration", metadata, target);
    LazyMetadataStorage.store(target, () => {
      TypeMetadataStorage.addInterfaceMetadata({ ...metadata });
    });
    addClassTypeMetadata(target, ClassType.INTERFACE);
  };
}
