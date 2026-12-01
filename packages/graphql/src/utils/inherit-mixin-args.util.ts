import type { Type } from "@nestjs/common";
import type { ObjectTypeMetadata } from "@nestjs/graphql/dist/schema-builder/metadata/object-type.metadata.js";

import { typeRegistrations } from "../constants/type-registrations.constants.js";
import { inheritMixinFields } from "./inherit-mixin-fields.util.js";

/**
 * Keeps Nest's explicit args ancestors, adding mixin fields only on the
 * compatible side of the requested args type's nearest category boundary.
 * @param chain - The explicit args types Nest collects, farthest parent first.
 * @returns The declarations visible for this use of the args type.
 */
export function inheritMixinArgs(
  chain: ObjectTypeMetadata[],
): ObjectTypeMetadata[] {
  const allowed = new Set<ObjectTypeMetadata>();
  for (
    let type = chain.at(-1)?.target as Type;
    type?.prototype;
    type = Object.getPrototypeOf(type) as Type
  ) {
    const args = typeRegistrations.ArgsType(type);
    if (args) {
      allowed.add(args);
    } else if (
      Object.values(typeRegistrations).some((lookup) => lookup(type))
    ) {
      break;
    }
  }
  return chain.map((entry) =>
    allowed.has(entry) ? inheritMixinFields(entry, "ArgsType") : entry,
  );
}
