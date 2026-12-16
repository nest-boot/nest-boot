import { registerEnumType } from "@nestjs/graphql";
import { assertEnumValueName } from "graphql";

import type { DynamicEnumMember } from "../interfaces/dynamic-enum-member.interface.js";

/**
 * Registers one string enum for sequential schema builds. Keep the returned
 * object in a stable module and replace its members before generating a schema.
 * @param options - GraphQL enum metadata.
 * @param options.name - Public enum type name.
 * @param options.description - Description for schema introspection.
 * @returns A stable enum reference for decorators and a member replacement function.
 */
export function createDynamicEnumType(options: {
  name: string;
  description: string;
}): readonly [
  enumType: Readonly<Record<string, string>>,
  setMembers: (members: Iterable<DynamicEnumMember>) => void,
] {
  const enumType: Record<string, string> = {};
  const valuesMap: Record<string, { description: string }> = {};

  registerEnumType(enumType, {
    name: options.name,
    description: options.description,
    valuesMap,
  });

  /**
   * Replaces all members. Only pass an empty set if the next schema omits the type.
   * @param members - Complete set of members for the next schema.
   * @throws {Error} If a member name is invalid, reserved or repeated.
   */
  function setMembers(members: Iterable<DynamicEnumMember>): void {
    const next = new Map<string, DynamicEnumMember>();
    for (const member of members) {
      const name = assertEnumValueName(member.name);
      if (name.startsWith("__")) {
        throw new Error(`Reserved ${options.name} enum value: ${name}`);
      }
      if (next.has(name)) {
        throw new Error(`Duplicate ${options.name} enum value: ${name}`);
      }
      next.set(name, member);
    }

    // GraphQL retains both references, so only mutate them after validation.
    for (const name of Object.keys(enumType)) {
      Reflect.deleteProperty(enumType, name);
      Reflect.deleteProperty(valuesMap, name);
    }
    for (const [name, { value, description }] of next) {
      enumType[name] = value;
      valuesMap[name] = { description };
    }
  }

  return [enumType, setMembers];
}
