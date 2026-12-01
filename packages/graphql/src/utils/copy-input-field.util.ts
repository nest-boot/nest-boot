import type { PropertyMetadata } from "@nestjs/graphql";

/**
 * Gives one input or args definition its own inferred default. Nest's type
 * thunk sets array depth on its original options only when the thunk runs.
 * @param field - Compiled field declaration.
 * @returns A field with schema-local options and the original type semantics.
 */
export function copyInputField(field: PropertyMetadata): PropertyMetadata {
  const options = { ...field.options };
  return {
    ...field,
    options,
    typeFn: () => {
      const type = field.typeFn();
      if (field.options.isArray) {
        options.isArray = true;
        options.arrayDepth = field.options.arrayDepth;
      }
      return type;
    },
  };
}
