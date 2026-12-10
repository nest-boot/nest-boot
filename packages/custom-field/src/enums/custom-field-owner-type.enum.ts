import { registerEnumType } from "@nest-boot/graphql";

import { syncCustomFieldOwnerEnumValuesMap } from "../utils/sync-custom-field-owner-enum-values-map.util.js";

/** Domain resource name supporting custom fields; values are populated from `CustomFieldModule.forFeature(...)`. */
export type CustomFieldOwnerType = string;

/** Dynamic GraphQL enum populated from all `CustomFieldModule.forFeature(...)` owner registrations. */
export const CustomFieldOwnerType: Record<string, string> = {};

registerEnumType(CustomFieldOwnerType, {
  name: "CustomFieldOwnerType",
  description:
    "Domain resource types in this application that support workspace custom field definitions.",
  valuesMap: syncCustomFieldOwnerEnumValuesMap(CustomFieldOwnerType),
});
