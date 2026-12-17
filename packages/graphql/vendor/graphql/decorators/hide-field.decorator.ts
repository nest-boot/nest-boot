import { HIDE_FIELD_METADATA } from "../graphql.constants.js";

/** Marks a property as internal for the schema builder and Nest Boot ESLint rules. */
export function HideField(): PropertyDecorator {
  return (target: Record<string, any>, propertyKey: string | symbol) => {
    Reflect.defineMetadata(HIDE_FIELD_METADATA, true, target, propertyKey);
  };
}
