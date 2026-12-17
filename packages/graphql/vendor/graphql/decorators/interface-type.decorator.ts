/**
 * The API surface of this module has been heavily inspired by the "type-graphql" library (https://github.com/MichalLytek/type-graphql), originally designed & released by Michal Lytek.
 * To avoid numerous breaking changes, the public API is backward-compatible and may resemble "type-graphql".
 */

import { isString } from "@nestjs/common/utils/shared.utils.js";
import { ClassType } from "../enums/class-type.enum.js";
import { ResolveTypeFn } from "../interfaces/index.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import { addClassTypeMetadata } from "../utils/add-class-type-metadata.util.js";

/**
 * Interface defining options that can be passed to `@InterfaceType()` decorator.
 *
 * @publicApi
 */
export interface InterfaceTypeOptions {
  /**
   * Description of the argument.
   */
  description?: string;
  /**
   * If `true`, type will not be registered in the schema.
   */
  isAbstract?: boolean;
  /**
   * Custom implementation of the "resolveType" function.
   */
  resolveType?: ResolveTypeFn<any, any>;
  /**
   * Interfaces implemented by this interface.
   */
  implements?: Function | Function[] | (() => Function | Function[]);
}

/**
 * Decorator that marks a class as a GraphQL interface type.
 *
 * @publicApi
 */
export function InterfaceType(options?: InterfaceTypeOptions): ClassDecorator;
/**
 * Decorator that marks a class as a GraphQL interface type.
 *
 * @publicApi
 */
export function InterfaceType(
  name: string,
  options?: InterfaceTypeOptions,
): ClassDecorator;
/**
 * Decorator that marks a class as a GraphQL interface type.
 *
 * @publicApi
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
      name: name || target.name,
      target,
      ...options,
      interfaces: options.implements,
    };
    // Resolver decorators need the name before a schema is built.
    Reflect.defineMetadata("graphql:interfaceDeclaration", metadata, target);
    LazyMetadataStorage.store(target, () =>
      TypeMetadataStorage.addInterfaceMetadata({ ...metadata }),
    );
    addClassTypeMetadata(target, ClassType.INTERFACE);
  };
}
