import { Type } from "@nestjs/common";
import { isFunction } from "@nestjs/common/utils/shared.utils.js";
import {
  applyIsOptionalDecorator,
  applyValidateIfDefinedDecorator,
  inheritPropertyInitializers,
  inheritTransformationMetadata,
  inheritValidationMetadata,
} from "@nestjs/mapped-types";

import { Field } from "../decorators/field.decorator.js";
import { getFieldsAndDecoratorForType } from "../schema-builder/utils/get-fields-and-decorator-for-type.util.js";
import type { ClassDecoratorFactory } from "../types/class-decorator-factory.type.js";
import { applyFieldDecorators } from "./apply-field-decorators.util.js";

interface PartialTypeOptions {
  decorator?: ClassDecoratorFactory;
  omitDefaultValues?: boolean;
  skipNullProperties?: boolean;
}

/**
 * @param optionsOrDecorator Mapped type options or class decorator.
 * @returns Whether the argument contains partial type options.
 */
function isPartialTypeOptions(
  optionsOrDecorator: PartialTypeOptions | ClassDecoratorFactory,
): optionsOrDecorator is PartialTypeOptions {
  return (
    optionsOrDecorator &&
    ("decorator" in optionsOrDecorator ||
      "omitDefaultValues" in optionsOrDecorator ||
      "skipNullProperties" in optionsOrDecorator)
  );
}

/**
 * @param classRef Class to inspect.
 * @param optionsOrDecorator Mapped type options or class decorator.
 * @returns Class with optional fields.
 */
export function partialType<T>(
  classRef: Type<T>,
  optionsOrDecorator?: ClassDecoratorFactory | PartialTypeOptions,
): Type<Partial<T>> {
  let decorator: ClassDecoratorFactory | undefined;
  let omitDefaultValues = false;
  let skipNullProperties = true;
  if (optionsOrDecorator && isPartialTypeOptions(optionsOrDecorator)) {
    decorator = optionsOrDecorator.decorator;
    omitDefaultValues = optionsOrDecorator.omitDefaultValues ?? false;
    skipNullProperties = optionsOrDecorator.skipNullProperties ?? true;
  } else {
    decorator = optionsOrDecorator;
  }
  const { fields, decoratorFactory } = getFieldsAndDecoratorForType(classRef, {
    decorator,
  });

  // Property initializers are default values too (the schema builder reads
  // them off an instance), so the ones of the fields are not inherited when
  // the default values are omitted.
  const fieldNames = new Set<string>();
  const isInheritedPredicate = (propertyKey: string) =>
    !omitDefaultValues || !fieldNames.has(propertyKey);
  abstract class PartialObjectType {
    constructor() {
      inheritPropertyInitializers(this, classRef, isInheritedPredicate);
    }
  }

  const applyPartialDecoratorFn = !skipNullProperties
    ? applyValidateIfDefinedDecorator
    : applyIsOptionalDecorator;

  (decorator ?? decoratorFactory)({ isAbstract: true })(PartialObjectType);

  inheritValidationMetadata(classRef, PartialObjectType);
  inheritTransformationMetadata(classRef, PartialObjectType);

  fields.forEach((item) => {
    fieldNames.add(item.name);
    if (isFunction(item.typeFn)) {
      // Execute type function eagerly to update the type options object (before "clone" operation)
      // when the passed function (e.g., @Field(() => Type)) lazily returns an array.
      item.typeFn();
    }
    Field(item.typeFn, {
      ...item.options,
      nullable:
        item.options.nullable === "items" ||
        item.options.nullable === "itemsAndList"
          ? "itemsAndList"
          : true,
      defaultValue: omitDefaultValues ? undefined : item.options.defaultValue,
    })(PartialObjectType.prototype, item.name);
    applyPartialDecoratorFn(PartialObjectType, item.name);
    applyFieldDecorators(PartialObjectType, item);
  });
  Object.defineProperty(PartialObjectType, "name", {
    value: `Partial${classRef.name}`,
  });
  return PartialObjectType as Type<Partial<T>>;
}
