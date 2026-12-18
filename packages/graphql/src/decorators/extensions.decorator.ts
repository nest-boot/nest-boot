import type { Abstract } from "@nestjs/common";

import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";

/**
 * Adds arbitrary data accessible through the "extensions" property to specified field, type, or handler.
 * @param value Value to process.
 * @returns Decorator attaching the extensions to its target.
 */
export function Extensions(
  value: Record<string, unknown>,
): MethodDecorator & ClassDecorator & PropertyDecorator {
  return (target: Abstract<object> | object, propertyKey?: string | symbol) => {
    LazyMetadataStorage.store(propertyKey ? target.constructor : target, () => {
      if (propertyKey) {
        TypeMetadataStorage.addExtensionsPropertyMetadata({
          target: target.constructor,
          fieldName: propertyKey as string,
          value,
        });
      } else {
        TypeMetadataStorage.addExtensionsMetadata({
          target: target as Abstract<object>,
          value,
        });
      }
    });
  };
}
