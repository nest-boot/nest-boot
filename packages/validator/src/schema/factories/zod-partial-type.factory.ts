import type { ZodClass } from "../../interfaces/zod-class.interface.js";
import type { ZodDtoData } from "../../types/zod-dto-data.type.js";
import type { ZodMappedTypeFactory } from "../../types/zod-mapped-type-factory.type.js";
import { copyFields } from "../utils/copy-fields.util.js";
import { copyUnknownKeysPolicy } from "../utils/copy-unknown-keys-policy.util.js";
import { createMappedClass } from "../utils/create-mapped-class.util.js";
import { optionalDefinition } from "../utils/optional-definition.util.js";

/**
 * Creates a partial DTO while preserving Zod field metadata.
 * @param source - DTO whose decorated fields become optional
 * @param factory - Optional Nest mapped-type helper, such as GraphQL's
 * `PartialType`
 * @returns A mapped class with optional Zod fields
 */
export function ZodPartialType<T extends object>(
  source: ZodClass<T>,
  factory: ZodMappedTypeFactory<T, Partial<ZodDtoData<T>>> = () =>
    createMappedClass(`Partial${source.name}`),
): ZodClass<Partial<ZodDtoData<T>>> {
  const target = factory(source);
  copyFields(source, target, undefined, optionalDefinition);
  copyUnknownKeysPolicy([source], target);
  return target;
}
