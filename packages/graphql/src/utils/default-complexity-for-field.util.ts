import { Extensions, type ReturnTypeFunc } from "#engine/graphql/index.js";

import { RETURN_TYPE_FOR_COMPLEXITY } from "../constants/field-complexity-defaults.constants.js";

const UNREFLECTABLE_RETURN_TYPES = new Set<unknown>([
  Promise,
  Array,
  Object,
  Function,
]);

/**
 * Records a return type for default complexity after field metadata is merged.
 * @param typeFn - The field's explicit GraphQL return type function, if supplied.
 * @returns The field metadata decorator.
 */
export function defaultComplexityForField(
  typeFn?: ReturnTypeFunc,
): PropertyDecorator & MethodDecorator {
  return (
    target: object,
    key: string | symbol,
    descriptor?: PropertyDescriptor,
  ) => {
    if (typeFn) {
      Extensions({ [RETURN_TYPE_FOR_COMPLEXITY]: typeFn })(target, key);
      return;
    }
    const reflectedType: unknown = Reflect.getMetadata(
      descriptor?.value ? "design:returntype" : "design:type",
      target,
      key,
    );
    if (reflectedType && !UNREFLECTABLE_RETURN_TYPES.has(reflectedType)) {
      Extensions({ [RETURN_TYPE_FOR_COMPLEXITY]: () => reflectedType })(
        target,
        key,
      );
    }
  };
}
