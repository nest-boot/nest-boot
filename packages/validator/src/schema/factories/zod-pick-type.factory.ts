import type { ZodClass } from "../../interfaces/zod-class.interface.js";
import type { ZodDtoData } from "../../types/zod-dto-data.type.js";
import type { ZodMappedTypeFactory } from "../../types/zod-mapped-type-factory.type.js";
import { copyFields } from "../utils/copy-fields.util.js";
import { copyUnknownKeysPolicy } from "../utils/copy-unknown-keys-policy.util.js";
import { createMappedClass } from "../utils/create-mapped-class.util.js";

/**
 * Creates a DTO containing selected fields while preserving Zod field metadata.
 * @param source - DTO to select fields from
 * @param keys - Data-property names to include
 * @param factory - Optional Nest mapped-type helper, such as GraphQL's
 * `PickType`
 * @returns A mapped class containing the selected Zod fields
 */
export function ZodPickType<
  T extends object,
  Key extends Extract<keyof ZodDtoData<T>, string>,
>(
  source: ZodClass<T>,
  keys: readonly Key[],
  factory: ZodMappedTypeFactory<
    T,
    Pick<ZodDtoData<T>, Key>,
    [readonly Key[]]
  > = () => createMappedClass(`Pick${source.name}`),
): ZodClass<Pick<ZodDtoData<T>, Key>> {
  const target = factory(source, keys);
  const selected = new Set<string>(keys);
  copyFields(source, target, (propertyName) => selected.has(propertyName));
  copyUnknownKeysPolicy([source], target);
  return target;
}
