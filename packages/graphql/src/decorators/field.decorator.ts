import { applyDecorators } from "@nestjs/common";
import {
  Field as NestField,
  type FieldOptions as NestFieldOptions,
  type ReturnTypeFunc,
  type ReturnTypeFuncValue,
} from "@nestjs/graphql";

import type { NativeFieldOptions } from "../types/native-field-options.type.js";
import type { ResolvedValue } from "../types/resolved-value.type.js";
import type { WithComplexity } from "../types/with-complexity.type.js";
import { defaultComplexityForField } from "../utils/default-complexity-for-field.util.js";
import { recordFieldHostClass } from "../utils/record-field-host-class.util.js";

interface FieldDecorator {
  (): PropertyDecorator & MethodDecorator;
  <T extends ReturnTypeFuncValue>(
    options: WithComplexity<NativeFieldOptions<T>, unknown>,
  ): PropertyDecorator & MethodDecorator;
  <T extends ReturnTypeFuncValue>(
    typeFunc?: ReturnTypeFunc<T>,
    options?: WithComplexity<NativeFieldOptions<T>, ResolvedValue<NoInfer<T>>>,
  ): PropertyDecorator & MethodDecorator;
}

export const Field: FieldDecorator = (
  typeOrOptions?: ReturnTypeFunc | NestFieldOptions,
  options?: NestFieldOptions,
) => {
  const decorator: PropertyDecorator & MethodDecorator = Reflect.apply(
    NestField,
    undefined,
    [typeOrOptions, options],
  );
  const typeFn =
    typeof typeOrOptions === "function" ? typeOrOptions : undefined;
  const recordHost: PropertyDecorator & MethodDecorator = (target: object) => {
    if (typeof target.constructor === "function") {
      recordFieldHostClass(
        target.constructor as abstract new (...args: never[]) => unknown,
      );
    }
  };
  return applyDecorators(
    recordHost,
    decorator,
    defaultComplexityForField(typeFn),
  );
};
