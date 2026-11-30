import { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";
import type { CustomFieldOwner } from "../interfaces/custom-field-owner.interface.js";

export const describeCustomField = (
  owner: CustomFieldOwner,
  d: CustomFieldDefinition,
) => ({
  definitionId: d.id,
  key: d.key,
  type: d.type,
  value: owner.customFields?.[d.id] ?? null,
  definition: d,
});
