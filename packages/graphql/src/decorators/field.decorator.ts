import { HIDE_FIELD_METADATA } from "../graphql.constants.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import type { FieldOptions } from "../types/field-options.type.js";
import type { FieldOptionsExtractor } from "../types/field-options-extractor.type.js";
import type { ResolvedValue } from "../types/resolved-value.type.js";
import type { ReturnTypeFunc } from "../types/return-type-func.type.js";
import type { ReturnTypeFuncValue } from "../types/return-type-func-value.type.js";
import type { WithComplexity } from "../types/with-complexity.type.js";
import { defaultComplexityForField } from "../utils/default-complexity-for-field.util.js";
import { reflectTypeFromMetadata } from "../utils/reflect-type-from-metadata.util.js";

interface FieldDecorator {
  (): PropertyDecorator & MethodDecorator;
  <T extends ReturnTypeFuncValue>(
    options: WithComplexity<FieldOptionsExtractor<T>, unknown>,
  ): PropertyDecorator & MethodDecorator;
  <T extends ReturnTypeFuncValue>(
    typeFunc?: ReturnTypeFunc<T>,
    options?: WithComplexity<
      FieldOptionsExtractor<T>,
      ResolvedValue<NoInfer<T>>
    >,
  ): PropertyDecorator & MethodDecorator;
}

export const Field: FieldDecorator = (
  typeOrOptions?: ReturnTypeFunc | FieldOptions,
  provided?: FieldOptions,
) => {
  const typeFunc =
    typeof typeOrOptions === "function" ? typeOrOptions : undefined;
  const options =
    (typeof typeOrOptions === "function"
      ? provided
      : (typeOrOptions ?? provided)) ?? {};
  return (
    prototype: object,
    key: string | symbol,
    descriptor?: PropertyDescriptor,
  ) => {
    const propertyKey = String(key);
    const applyMetadataFn = () => {
      if (Reflect.getOwnMetadata(HIDE_FIELD_METADATA, prototype, propertyKey)) {
        return;
      }
      const isResolver = !!descriptor;
      const isResolverMethod = !!descriptor?.value;

      const { typeFn: getType, options: typeOptions } = reflectTypeFromMetadata(
        {
          metadataKey: isResolverMethod ? "design:returntype" : "design:type",
          prototype,
          propertyKey,
          explicitTypeFn: typeFunc,
          typeOptions: options,
        },
      );

      TypeMetadataStorage.addClassFieldMetadata({
        name: propertyKey,
        schemaName: options.name ?? propertyKey,
        typeFn: getType,
        options: typeOptions,
        target: prototype.constructor,
        description: options.description,
        deprecationReason: options.deprecationReason,
        complexity: options.complexity,
      });

      if (isResolver) {
        TypeMetadataStorage.addResolverPropertyMetadata({
          kind: "internal",
          methodName: propertyKey,
          schemaName: options.name ?? propertyKey,
          target: prototype.constructor,
          complexity: options.complexity,
        });
      }
    };
    LazyMetadataStorage.store(prototype.constructor, applyMetadataFn);
    defaultComplexityForField(typeFunc)(prototype, key, descriptor);
  };
};
