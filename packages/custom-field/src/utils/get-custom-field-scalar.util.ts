import type { CustomFieldType } from "../enums/custom-field-type.enum.js";
import type { scalarSchemas } from "../schemas/custom-field-scalar.schema.js";

/**
 * @param type - Custom field type, including list variants.
 * @returns The scalar type used to validate each value.
 */
export function getCustomFieldScalar(type: CustomFieldType) {
  return type.replace(/_list$/, "") as keyof typeof scalarSchemas;
}
