import type { CustomField } from "../dtos/custom-field.object.js";
import type { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";
import type { CustomFieldOwner } from "../interfaces/custom-field-owner.interface.js";

export const describeCustomField = (
  { customFields }: CustomFieldOwner,
  d: CustomFieldDefinition,
): CustomField => ({
  definitionId: d.id,
  key: d.key,
  type: d.type,
  jsonValue:
    customFields && Object.hasOwn(customFields, d.id)
      ? customFields[d.id]
      : null,
  definition: d,
});
