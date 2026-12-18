import { isString } from "@nestjs/common/utils/shared.utils.js";

import { ClassType } from "../enums/class-type.enum.js";
import type { InputTypeOptions } from "../interfaces/input-type-options.interface.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import { addClassTypeMetadata } from "../utils/add-class-type-metadata.util.js";

/**
 * Decorator that marks a class as a GraphQL input type.
 * @param nameOrOptions Schema name or type options.
 * @param inputTypeOptions Options for the input type.
 * @returns Class decorator registering the input type.
 */
export function InputType(
  nameOrOptions?: string | InputTypeOptions,
  inputTypeOptions?: InputTypeOptions,
): ClassDecorator {
  const [name, options = {}] = isString(nameOrOptions)
    ? [nameOrOptions, inputTypeOptions]
    : [undefined, nameOrOptions];

  return (target) => {
    const metadata = {
      target,
      name: name ?? target.name,
      description: options.description,
      isAbstract: options.isAbstract,
      isOneOf: options.isOneOf,
    };
    LazyMetadataStorage.store(target, () => {
      TypeMetadataStorage.addInputTypeMetadata({ ...metadata });
    });
    addClassTypeMetadata(target, ClassType.INPUT);
  };
}
