import { Type } from "@nestjs/common";
import { isFunction } from "@nestjs/common/utils/shared.utils.js";
import {
  inheritPropertyInitializers,
  inheritTransformationMetadata,
  inheritValidationMetadata,
} from "@nestjs/mapped-types";

import { Field } from "../decorators/field.decorator.js";
import { getFieldsAndDecoratorForType } from "../schema-builder/utils/get-fields-and-decorator-for-type.util.js";
import type { ClassDecoratorFactory } from "../types/class-decorator-factory.type.js";
import { applyFieldDecorators } from "./apply-field-decorators.util.js";

/**
 * @param classRef Class to inspect.
 * @param keys Selected property names.
 * @param decorator Class decorator identifying the type.
 * @returns Class containing only the selected fields.
 */
export function pickType<T, K extends keyof T>(
  classRef: Type<T>,
  keys: readonly K[],
  decorator?: ClassDecoratorFactory,
): Type<Pick<T, (typeof keys)[number]>> {
  const { fields, decoratorFactory } = getFieldsAndDecoratorForType(classRef, {
    decorator,
  });

  // Property keys are passed as strings, whereas "keyof T" is a number for a
  // numeric property (e.g. a numeric enum member)
  const pickedKeys = keys.map((key) =>
    typeof key === "number" ? String(key) : key,
  );
  const isInheritedPredicate = (propertyKey: string) =>
    pickedKeys.includes(propertyKey);
  abstract class PickObjectType {
    constructor() {
      inheritPropertyInitializers(this, classRef, isInheritedPredicate);
    }
  }
  decoratorFactory({ isAbstract: true })(PickObjectType);
  if (decorator && decorator !== decoratorFactory) {
    decorator({ isAbstract: true })(PickObjectType);
  }

  inheritValidationMetadata(classRef, PickObjectType, isInheritedPredicate);
  inheritTransformationMetadata(classRef, PickObjectType, isInheritedPredicate);

  fields
    .filter((item) => isInheritedPredicate(item.name))
    .forEach((item) => {
      if (isFunction(item.typeFn)) {
        // Execute type function eagerly to update the type options object (before "clone" operation)
        // when the passed function (e.g., @Field(() => Type)) lazily returns an array.
        item.typeFn();
      }

      Field(item.typeFn, { ...item.options })(
        PickObjectType.prototype,
        item.name,
      );
      applyFieldDecorators(PickObjectType, item);
    });
  return PickObjectType as Type<Pick<T, (typeof keys)[number]>>;
}
