import { isString } from "@nestjs/common/utils/shared.utils.js";

import { ClassType } from "../enums/class-type.enum.js";
import { OBJECT_TYPE_DECLARATION } from "../graphql.constants.js";
import type { ObjectTypeOptions } from "../interfaces/object-type-options.interface.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import { addClassTypeMetadata } from "../utils/add-class-type-metadata.util.js";
import { Complexity } from "./complexity.decorator.js";

/**
 * Decorator that marks a class as a GraphQL type.
 * @template Result - Object returned by the resolver.
 * @param nameOrOptions Schema name or type options.
 * @param objectTypeOptions Options for the object type.
 * @returns Class decorator registering the object type.
 */
export function ObjectType<Result = unknown>(
  nameOrOptions?: string | ObjectTypeOptions<Result>,
  objectTypeOptions?: ObjectTypeOptions<Result>,
): ClassDecorator {
  const [name, options = {}] = isString(nameOrOptions)
    ? [nameOrOptions, objectTypeOptions]
    : [undefined, nameOrOptions];

  return (target) => {
    if (options.complexity !== undefined) {
      Complexity(options.complexity)(target);
    }
    const parentType = TypeMetadataStorage.getObjectTypeMetadataByTarget(
      Object.getPrototypeOf(target),
    );

    const metadata = {
      name: name ?? target.name,
      target,
      description: parentType?.inheritDescription
        ? (options.description ?? parentType?.description)
        : options.description,
      interfaces: options.implements,
      isAbstract: options.isAbstract,
      inheritDescription: options.inheritDescription,
    };

    // Keep the declaration available before a schema is built.
    Reflect.defineMetadata(OBJECT_TYPE_DECLARATION, metadata, target);
    LazyMetadataStorage.store(target, () => {
      TypeMetadataStorage.addObjectTypeMetadata({ ...metadata });
    });

    addClassTypeMetadata(target, ClassType.OBJECT);
  };
}
