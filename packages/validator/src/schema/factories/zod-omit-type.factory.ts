import type { ZodClass } from "../../interfaces/zod-class.interface.js";
import type { ZodDtoData } from "../../types/zod-dto-data.type.js";
import type { ZodMappedTypeFactory } from "../../types/zod-mapped-type-factory.type.js";
import { copyFields } from "../utils/copy-fields.util.js";
import { copyUnknownKeysPolicy } from "../utils/copy-unknown-keys-policy.util.js";
import { createMappedClass } from "../utils/create-mapped-class.util.js";

/**
 * Creates a DTO without selected fields while preserving Zod field metadata.
 * @param source - DTO to remove fields from
 * @param keys - Data-property names to exclude
 * @param factory - Optional Nest mapped-type helper, such as GraphQL's
 * `OmitType`
 * @returns A mapped class without the selected Zod fields
 */
export function ZodOmitType<
  T extends object,
  Key extends Extract<keyof ZodDtoData<T>, string>,
>(
  source: ZodClass<T>,
  keys: readonly Key[],
  factory: ZodMappedTypeFactory<
    T,
    Omit<ZodDtoData<T>, Key>,
    [readonly Key[]]
  > = () => createMappedClass(`Omit${source.name}`),
): ZodClass<Omit<ZodDtoData<T>, Key>> {
  const target = factory(source, keys);
  const omitted = new Set<string>(keys);
  copyFields(source, target, (propertyName) => !omitted.has(propertyName));
  copyUnknownKeysPolicy([source], target);
  return target;
}
