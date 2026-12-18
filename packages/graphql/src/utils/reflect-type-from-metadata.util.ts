import { Type } from "@nestjs/common";

import type { ReflectTypeOptions } from "../interfaces/reflect-type-options.interface.js";
import type { TypeMetadata } from "../interfaces/type-metadata.interface.js";
import { UndefinedTypeError } from "../schema-builder/errors/undefined-type.error.js";
import type { ReturnTypeFunc } from "../types/return-type-func.type.js";
import type { TypeOptions } from "../types/type-options.type.js";

const NOT_ALLOWED_TYPES: Type[] = [Promise, Array, Object, Function];

/**
 * @param reflectOptions Metadata lookup settings.
 * @returns Type function and options derived from the declaration.
 */
export function reflectTypeFromMetadata(
  reflectOptions: ReflectTypeOptions,
): TypeMetadata {
  const {
    metadataKey,
    prototype,
    propertyKey,
    explicitTypeFn,
    typeOptions = {},
    index,
  } = reflectOptions;

  const options = { ...typeOptions };
  const reflectedType: Type<unknown>[] | Type<unknown> = Reflect.getMetadata(
    metadataKey,
    prototype,
    propertyKey,
  );
  const implicitType = extractTypeIfArray(
    metadataKey,
    reflectedType,
    index ?? 0,
  );
  const isNotAllowed = implicitType && NOT_ALLOWED_TYPES.includes(implicitType);
  if (!explicitTypeFn && (!implicitType || isNotAllowed)) {
    throw new UndefinedTypeError(
      prototype.constructor.name,
      propertyKey,
      index,
    );
  }
  if (explicitTypeFn) {
    return {
      typeFn: createWrappedExplicitTypeFn(explicitTypeFn, options),
      options,
    };
  }
  return {
    typeFn: () => implicitType,
    options:
      implicitType === Array
        ? {
            ...options,
            isArray: true,
            arrayDepth: 1,
          }
        : options,
  };
}

/**
 * @param metadataKey Reflection key for the decorated member.
 * @param reflectedType Type obtained through reflection.
 * @param index Parameter position.
 * @returns Reflected type at the parameter index or the original type.
 */
function extractTypeIfArray(
  metadataKey: "design:type" | "design:returntype" | "design:paramtypes",
  reflectedType: Type<unknown> | Type<unknown>[],
  index: number,
): Type<unknown> {
  if (metadataKey === "design:paramtypes") {
    return (reflectedType as Type<unknown>[])[index];
  }
  return reflectedType as Type<unknown>;
}

type DeepArray<T> = (DeepArray<T> | T)[];

/**
 * @param types Nested list type.
 * @param depth Number of list wrappers already visited.
 * @returns Innermost type and number of list wrappers.
 */
function getTypeReferenceAndArrayDepth<T = any>(
  types: DeepArray<T>,
  depth = 1,
) {
  const [typeOrArray] = types;
  if (!Array.isArray(typeOrArray)) {
    return { depth, typeRef: typeOrArray };
  }
  return getTypeReferenceAndArrayDepth(typeOrArray, depth + 1);
}

/**
 * @param explicitTypeFn Lazy reference supplied by the decorator.
 * @param options Configuration for this declaration.
 * @returns Lazy type function that records list nesting.
 */
function createWrappedExplicitTypeFn(
  explicitTypeFn: ReturnTypeFunc,
  options: TypeOptions,
) {
  return () => {
    const explicitTypeRef = explicitTypeFn();
    if (Array.isArray(explicitTypeRef)) {
      const { depth, typeRef } = getTypeReferenceAndArrayDepth(explicitTypeRef);
      options.isArray = true;
      options.arrayDepth = depth;
      return typeRef;
    }
    return explicitTypeRef;
  };
}
