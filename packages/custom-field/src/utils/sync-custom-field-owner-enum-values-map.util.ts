const enumValuesMapRegistry = new WeakMap<
  Record<string, string>,
  Record<string, { description: string }>
>();

/**
 * Creates or updates the mutable GraphQL enum `valuesMap` for {@link CustomFieldOwnerType}.
 * @param target - Dynamic custom field owner enum object mapped from GraphQL key to owner name.
 * @returns Mutable `valuesMap` object registered with `registerEnumType`.
 */
export function syncCustomFieldOwnerEnumValuesMap(
  target: Record<string, string>,
): Record<string, { description: string }> {
  let valuesMap = enumValuesMapRegistry.get(target);
  if (!valuesMap) {
    valuesMap = {};
    enumValuesMapRegistry.set(target, valuesMap);
  } else {
    for (const key of Object.keys(valuesMap)) {
      Reflect.deleteProperty(valuesMap, key);
    }
  }
  for (const [key, name] of Object.entries(target)) {
    valuesMap[key] = {
      description: `Custom fields attached to \`${name}\` resources.`,
    };
  }
  return valuesMap;
}
