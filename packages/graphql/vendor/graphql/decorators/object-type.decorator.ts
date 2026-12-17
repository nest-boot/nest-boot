/**
 * The API surface of this module has been heavily inspired by the "type-graphql" library (https://github.com/MichalLytek/type-graphql), originally designed & released by Michal Lytek.
 * To avoid numerous breaking changes, the public API is backward-compatible and may resemble "type-graphql".
 */

import { isString } from "@nestjs/common/utils/shared.utils.js";
import { ClassType } from "../enums/class-type.enum.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import { addClassTypeMetadata } from "../utils/add-class-type-metadata.util.js";

/**
 * Interface defining options that can be passed to `@ObjectType()` decorator
 *
 * @publicApi
 */
export interface ObjectTypeOptions {
  /**
   * Description of the input type.
   */
  description?: string;
  /**
   * If `true`, type will not be registered in the schema.
   */
  isAbstract?: boolean;
  /**
   * Interfaces implemented by this object type.
   */
  implements?: Function | Function[] | (() => Function | Function[]);
  /**
   * If `true`, direct descendant classes will inherit the parent's description if own description is not set.
   * Also works on classes marked with `isAbstract: true`.
   */
  inheritDescription?: boolean;
}

/**
 * Decorator that marks a class as a GraphQL type.
 *
 * @publicApi
 */
export function ObjectType(): ClassDecorator;
/**
 * Decorator that marks a class as a GraphQL type.
 *
 * @publicApi
 */
export function ObjectType(options: ObjectTypeOptions): ClassDecorator;
/**
 * Decorator that marks a class as a GraphQL type.
 *
 * @publicApi
 */
export function ObjectType(
  name: string,
  options?: ObjectTypeOptions,
): ClassDecorator;
/**
 * Decorator that marks a class as a GraphQL type.
 *
 * @publicApi
 */
export function ObjectType(
  nameOrOptions?: string | ObjectTypeOptions,
  objectTypeOptions?: ObjectTypeOptions,
): ClassDecorator {
  const [name, options = {}] = isString(nameOrOptions)
    ? [nameOrOptions, objectTypeOptions]
    : [undefined, nameOrOptions];

  return (target) => {
    const parentType = TypeMetadataStorage.getObjectTypeMetadataByTarget(
      Object.getPrototypeOf(target),
    );

    const metadata = {
      name: name || target.name,
      target,
      description: parentType?.inheritDescription
        ? (options.description ?? parentType?.description)
        : options.description,
      interfaces: options.implements,
      isAbstract: options.isAbstract,
      inheritDescription: options.inheritDescription,
    };

    // Keep the declaration available before a schema is built.
    Reflect.defineMetadata("graphql:objectDeclaration", metadata, target);
    LazyMetadataStorage.store(target, () =>
      TypeMetadataStorage.addObjectTypeMetadata({ ...metadata }),
    );

    addClassTypeMetadata(target, ClassType.OBJECT);
  };
}
