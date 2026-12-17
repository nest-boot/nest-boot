import { Type } from "@nestjs/common";
import { isFunction } from "@nestjs/common/utils/shared.utils.js";
import {
  applyIsOptionalDecorator,
  applyValidateIfDefinedDecorator,
  inheritPropertyInitializers,
  inheritTransformationMetadata,
  inheritValidationMetadata,
} from "@nestjs/mapped-types";
import { Field } from "../decorators/index.js";
import { ClassDecoratorFactory } from "../interfaces/class-decorator-factory.interface.js";
import { getFieldsAndDecoratorForType } from "../schema-builder/utils/get-fields-and-decorator.util.js";
import { applyFieldDecorators } from "./type-helpers.utils.js";

interface PartialTypeOptions {
  decorator?: ClassDecoratorFactory;
  omitDefaultValues?: boolean;
  skipNullProperties?: boolean;
}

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

export function PartialType<T>(
  classRef: Type<T>,
  optionsOrDecorator?: ClassDecoratorFactory | PartialTypeOptions,
): Type<Partial<T>> {
  let decorator: ClassDecoratorFactory | undefined;
  let omitDefaultValues = false;
  let skipNullProperties = true;
  if (isPartialTypeOptions(optionsOrDecorator)) {
    decorator = optionsOrDecorator.decorator;
    omitDefaultValues = optionsOrDecorator.omitDefaultValues;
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

  const applyPartialDecoratorFn =
    skipNullProperties === false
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
    applyFieldDecorators(PartialObjectType, item, classRef);
  });
  Object.defineProperty(PartialObjectType, "name", {
    value: `Partial${classRef.name}`,
  });
  return PartialObjectType as Type<Partial<T>>;
}
