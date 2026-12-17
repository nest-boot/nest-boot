import { Type } from "@nestjs/common";
import { isFunction } from "@nestjs/common/utils/shared.utils.js";
import {
  inheritPropertyInitializers,
  inheritTransformationMetadata,
  inheritValidationMetadata,
} from "@nestjs/mapped-types";
import { Field } from "../decorators/index.js";
import { ClassDecoratorFactory } from "../interfaces/class-decorator-factory.interface.js";
import { getFieldsAndDecoratorForType } from "../schema-builder/utils/get-fields-and-decorator.util.js";
import { applyFieldDecorators } from "./type-helpers.utils.js";

export function OmitType<T, K extends keyof T>(
  classRef: Type<T>,
  keys: readonly K[],
  decorator?: ClassDecoratorFactory,
): Type<Omit<T, (typeof keys)[number]>> {
  const { fields, decoratorFactory } = getFieldsAndDecoratorForType(classRef, {
    decorator,
  });

  // Property keys are passed as strings, whereas "keyof T" is a number for a
  // numeric property (e.g. a numeric enum member)
  const omittedKeys = keys.map((key) =>
    typeof key === "number" ? String(key) : key,
  );
  const isInheritedPredicate = (propertyKey: string) =>
    !omittedKeys.includes(propertyKey);
  abstract class OmitObjectType {
    constructor() {
      inheritPropertyInitializers(this, classRef, isInheritedPredicate);
    }
  }
  (decorator ?? decoratorFactory)({ isAbstract: true })(OmitObjectType);

  inheritValidationMetadata(classRef, OmitObjectType, isInheritedPredicate);
  inheritTransformationMetadata(classRef, OmitObjectType, isInheritedPredicate);

  fields
    .filter((item) => isInheritedPredicate(item.name))
    .forEach((item) => {
      if (isFunction(item.typeFn)) {
        // Execute type function eagerly to update the type options object (before "clone" operation)
        // when the passed function (e.g., @Field(() => Type)) lazily returns an array.
        item.typeFn();
      }

      Field(item.typeFn, { ...item.options })(
        OmitObjectType.prototype,
        item.name,
      );
      applyFieldDecorators(OmitObjectType, item, classRef);
    });
  return OmitObjectType as Type<Omit<T, (typeof keys)[number]>>;
}
