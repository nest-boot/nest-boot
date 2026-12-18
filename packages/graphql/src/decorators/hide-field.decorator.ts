import { HIDE_FIELD_METADATA } from "../graphql.constants.js";

/**
 * Marks a property as internal for the schema builder and Nest Boot ESLint rules.
 * @returns Decorator marking a field as hidden.
 */
export function HideField(): PropertyDecorator {
  return (target: Record<string, any>, propertyKey: string | symbol) => {
    Reflect.defineMetadata(HIDE_FIELD_METADATA, true, target, propertyKey);
  };
}
