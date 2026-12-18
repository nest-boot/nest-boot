import { SetMetadata } from "@nestjs/common";
import {
  isFunction,
  isObject,
  isString,
} from "@nestjs/common/utils/shared.utils.js";

import {
  RESOLVER_NAME_METADATA,
  RESOLVER_PROPERTY_METADATA,
} from "../graphql.constants.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import type { GqlTypeReference } from "../types/gql-type-reference.type.js";
import type { ResolveFieldOptions } from "../types/resolve-field-options.type.js";
import type { ResolvedValue } from "../types/resolved-value.type.js";
import type { ReturnTypeFunc } from "../types/return-type-func.type.js";
import type { ReturnTypeFuncValue } from "../types/return-type-func-value.type.js";
import type { TypeOptions } from "../types/type-options.type.js";
import { defaultComplexityForField } from "../utils/default-complexity-for-field.util.js";
import { reflectTypeFromMetadata } from "../utils/reflect-type-from-metadata.util.js";

interface ResolveFieldDecorator {
  (options?: ResolveFieldOptions): MethodDecorator;
  <T extends ReturnTypeFuncValue>(
    typeFunc: ReturnTypeFunc<T>,
    options?: ResolveFieldOptions<any, ResolvedValue<NoInfer<T>>>,
  ): MethodDecorator;
  (name?: string, options?: ResolveFieldOptions): MethodDecorator;
  <T extends ReturnTypeFuncValue>(
    name: string | undefined,
    typeFunc?: ReturnTypeFunc<T>,
    options?: ResolveFieldOptions<any, ResolvedValue<NoInfer<T>>>,
  ): MethodDecorator;
}

export const ResolveField: ResolveFieldDecorator = (
  propertyNameOrFunc?: string | ReturnTypeFunc | ResolveFieldOptions,
  typeFuncOrOptions?: ReturnTypeFunc | ResolveFieldOptions,
  resolveFieldOptions?: ResolveFieldOptions,
): MethodDecorator => {
  return (target, propertyKey, descriptor) => {
    const key = String(propertyKey);
    // Every parameter is optional and may be passed as "undefined" (e.g.
    // `@ResolveField('name', undefined, options)`), so the arguments are told
    // apart by their type rather than by their position.
    const args = [propertyNameOrFunc, typeFuncOrOptions, resolveFieldOptions];
    const typeFunc = args.find((arg) => isFunction(arg));
    let options = args.find((arg) => isObject(arg)) as ResolveFieldOptions;
    const propertyName = isString(propertyNameOrFunc)
      ? propertyNameOrFunc
      : options?.name;

    SetMetadata(RESOLVER_NAME_METADATA, propertyName)(target, key, descriptor);
    SetMetadata(RESOLVER_PROPERTY_METADATA, true)(target, key, descriptor);
    options = isObject(options)
      ? {
          ...options,
          // The handler is bound by "propertyName" (see above), so the schema
          // field has to carry that name too, whatever "options.name" holds
          name: propertyName,
        }
      : propertyName
        ? { name: propertyName }
        : {};

    LazyMetadataStorage.store(target.constructor, () => {
      let typeOptions: TypeOptions,
        typeFn: ((type?: any) => GqlTypeReference) | undefined;
      try {
        const implicitTypeMetadata = reflectTypeFromMetadata({
          metadataKey: "design:returntype",
          prototype: target,
          propertyKey: key,
          explicitTypeFn: typeFunc,
          typeOptions: options as any,
        });
        typeOptions = implicitTypeMetadata.options;
        typeFn = implicitTypeMetadata.typeFn;
      } catch {
        // No type to reflect: the field must be declared on the model, which
        // the options (e.g. "nullable") still apply to.
        typeOptions = { ...options };
      }

      TypeMetadataStorage.addResolverPropertyMetadata({
        kind: "external",
        methodName: key,
        schemaName: options.name ?? key,
        target: target.constructor,
        typeFn,
        typeOptions,
        description: options.description,
        deprecationReason: options.deprecationReason,
        complexity: options.complexity,
      });
    });
    defaultComplexityForField(typeFunc)(target, key);
  };
};
