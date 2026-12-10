import { CustomFieldEnumRegistry } from "./custom-field-enum-registry.js";
import { CustomFieldOwnerType } from "./enums/custom-field-owner-type.enum.js";
import type { CustomFieldOwnerClass } from "./types/custom-field-owner-class.type.js";
import { syncCustomFieldOwnerEnumValuesMap } from "./utils/sync-custom-field-owner-enum-values-map.util.js";

it("retains owner metadata until the last owning application closes", () => {
  const owners = new Map<string, CustomFieldOwnerClass>([
    ["Issue", class Issue {} as CustomFieldOwnerClass],
  ]);
  const first = new CustomFieldEnumRegistry(owners);
  const second = new CustomFieldEnumRegistry(owners);
  const empty = new CustomFieldEnumRegistry(new Map());
  const descriptions = syncCustomFieldOwnerEnumValuesMap(CustomFieldOwnerType);
  try {
    empty.onModuleDestroy();
    first.onModuleDestroy();
    first.onModuleDestroy();
    expect(CustomFieldOwnerType).toEqual({ ISSUE: "Issue" });
    expect(descriptions).toHaveProperty("ISSUE");
  } finally {
    second.onModuleDestroy();
  }
  expect(CustomFieldOwnerType).toEqual({});
  expect(descriptions).toEqual({});
});
