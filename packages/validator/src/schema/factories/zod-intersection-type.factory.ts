import type { ZodClass } from "../../interfaces/zod-class.interface.js";
import type { ZodDtoMerge } from "../../types/zod-dto-merge.type.js";
import type { ZodMappedTypeFactory } from "../../types/zod-mapped-type-factory.type.js";
import { copyFields } from "../utils/copy-fields.util.js";
import { copyUnknownKeysPolicy } from "../utils/copy-unknown-keys-policy.util.js";
import { createMappedClass } from "../utils/create-mapped-class.util.js";

/**
 * Creates an intersection DTO while preserving Zod field metadata from both
 * inputs. Fields from the second DTO override fields with the same name from
 * the first at runtime and in the inferred output type.
 * @param first - First DTO in the intersection
 * @param second - Second DTO in the intersection
 * @param factory - Optional Nest mapped-type helper, such as GraphQL's
 * `IntersectionType`
 * @returns A mapped class containing both DTO field sets
 */
export function ZodIntersectionType<
  First extends object,
  Second extends object,
>(
  first: ZodClass<First>,
  second: ZodClass<Second>,
  factory: ZodMappedTypeFactory<
    First,
    ZodDtoMerge<First, Second>,
    [ZodClass<Second>]
  > = () => createMappedClass(`Intersection${first.name}${second.name}`),
): ZodClass<ZodDtoMerge<First, Second>> {
  const target = factory(first, second);
  copyFields(first, target);
  copyFields(second, target);
  copyUnknownKeysPolicy([first, second], target);
  return target;
}
