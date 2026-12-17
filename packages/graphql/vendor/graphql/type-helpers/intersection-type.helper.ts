import { Type } from "@nestjs/common";
import { isFunction } from "@nestjs/common/utils/shared.utils.js";
import {
  inheritPropertyInitializers,
  inheritTransformationMetadata,
  inheritValidationMetadata,
} from "@nestjs/mapped-types";
import { Field, FieldOptions, InputType } from "../decorators/index.js";
import { ClassDecoratorFactory } from "../interfaces/class-decorator-factory.interface.js";
import { getFieldsAndDecoratorForType } from "../schema-builder/utils/get-fields-and-decorator.util.js";
import { applyFieldDecorators } from "./type-helpers.utils.js";

/**
 * Options of a property declared by both classes. The result is typed
 * "A & B", so the property must satisfy both declarations: it (or its list
 * items) is nullable only if both declare it so. Its type and other options are those of the first class.
 */
function intersectFieldOptions(
  optionsA: FieldOptions,
  optionsB: FieldOptions,
  isInputType: boolean,
): FieldOptions {
  const isListNullable = [optionsA.nullable, optionsB.nullable].every(
    (nullable) => nullable === true || nullable === "itemsAndList",
  );
  const areItemsNullable = [optionsA.nullable, optionsB.nullable].every(
    (nullable) => nullable === "items" || nullable === "itemsAndList",
  );
  let nullable: FieldOptions["nullable"];
  if (areItemsNullable) {
    nullable = isListNullable ? "itemsAndList" : "items";
  } else if (isListNullable) {
    nullable = true;
  } else if (optionsA.nullable === false || optionsB.nullable === false) {
    nullable = false;
  }
  // Drop a default value the stricter field cannot have (any default with
  // "items", "null" for a non-nullable field), as the first class allowed it
  const isNotNullable = !nullable || nullable === "items";
  const defaultValue =
    nullable === "items" || (isNotNullable && optionsA.defaultValue === null)
      ? undefined
      : optionsA.defaultValue;

  return {
    ...optionsA,
    description: optionsA.description ?? optionsB.description,
    // A required input field cannot be deprecated
    deprecationReason:
      isInputType && isNotNullable && defaultValue === undefined
        ? undefined
        : (optionsA.deprecationReason ?? optionsB.deprecationReason),
    nullable,
    defaultValue,
  };
}

export function IntersectionType<A, B>(
  classARef: Type<A>,
  classBRef: Type<B>,
  decorator?: ClassDecoratorFactory,
): Type<A & B> {
  const { decoratorFactory, fields: fieldsA } = getFieldsAndDecoratorForType(
    classARef,
    { decorator },
  );
  // Class B is read as the kind of type the intersection is built as.
  const decoratorB = decorator ?? decoratorFactory;
  const { fields: fieldsB } = getFieldsAndDecoratorForType(classBRef, {
    decorator: decoratorB,
  });

  abstract class IntersectionObjectType {
    constructor() {
      inheritPropertyInitializers(this, classARef);
      inheritPropertyInitializers(this, classBRef);
    }
  }
  (decorator ?? decoratorFactory)({ isAbstract: true })(IntersectionObjectType);

  inheritValidationMetadata(classARef, IntersectionObjectType);
  inheritTransformationMetadata(classARef, IntersectionObjectType);
  inheritValidationMetadata(classBRef, IntersectionObjectType);
  inheritTransformationMetadata(classBRef, IntersectionObjectType);

  [...fieldsA, ...fieldsB].forEach((item) => {
    if (isFunction(item.typeFn)) {
      // Execute type function eagerly to update the type options object (before "clone" operation)
      // when the passed function (e.g., @Field(() => Type)) lazily returns an array.
      item.typeFn();
    }
  });
  const fieldsBByName = new Map(fieldsB.map((item) => [item.name, item]));
  const fieldsAByName = new Map(fieldsA.map((item) => [item.name, item]));

  fieldsA.forEach((item) => {
    const sharedItem = fieldsBByName.get(item.name);
    Field(
      item.typeFn,
      sharedItem
        ? intersectFieldOptions(
            item.options,
            sharedItem.options,
            decoratorB === InputType,
          )
        : { ...item.options },
    )(IntersectionObjectType.prototype, item.name);
    applyFieldDecorators(IntersectionObjectType, item);

    if (sharedItem) {
      applyFieldDecorators(IntersectionObjectType, sharedItem);
    }
  });
  fieldsB
    .filter((item) => !fieldsAByName.has(item.name))
    .forEach((item) => {
      Field(item.typeFn, { ...item.options })(
        IntersectionObjectType.prototype,
        item.name,
      );
      applyFieldDecorators(IntersectionObjectType, item);
    });
  Object.defineProperty(IntersectionObjectType, "name", {
    value: `Intersection${classARef.name}${classBRef.name}`,
  });
  return IntersectionObjectType as Type<A & B>;
}
