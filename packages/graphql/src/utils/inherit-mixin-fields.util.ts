import type { Type } from "@nestjs/common";
import type { PropertyMetadata } from "@nestjs/graphql";
import { mergeInheritedFields } from "@nestjs/graphql/dist/schema-builder/helpers/merge-inherited-fields.helper.js";
import type { ObjectTypeMetadata } from "@nestjs/graphql/dist/schema-builder/metadata/object-type.metadata.js";
import { getInterfacesArray } from "@nestjs/graphql/dist/schema-builder/utils/get-interfaces-array.util.js";

import {
  compileDeclarations,
  typeRegistrations,
} from "../constants/type-registrations.constants.js";

/**
 * Fills an immediate gap in a type's inheritance chain. A direct registered
 * parent is already inherited by Nest. ArgsFactory visits registered args
 * ancestors itself, so an args entry only contributes its adjacent mixins.
 * @param item - The child's compiled declarations, including resolver overrides.
 * @param kind - GraphQL category being built.
 * @param visible - Registrations available in this schema, when module-scoped.
 * @returns Metadata for this consumer; source registrations remain independent.
 */
export function inheritMixinFields(
  item: ObjectTypeMetadata,
  kind: keyof typeof typeRegistrations,
  visible?: ReadonlySet<ObjectTypeMetadata>,
): ObjectTypeMetadata {
  const fields: PropertyMetadata[][] = [];
  const interfaces: ObjectTypeMetadata[] = [];
  let isOneOf = item.isOneOf;
  for (
    let parent = Object.getPrototypeOf(item.target) as Type;
    parent?.prototype;
    parent = Object.getPrototypeOf(parent) as Type
  ) {
    let entry: ObjectTypeMetadata | undefined = typeRegistrations[kind](parent);
    if (kind === "ObjectType" && (!entry || (visible && !visible.has(entry)))) {
      const iface = typeRegistrations.InterfaceType(parent);
      if (iface && (!visible || visible.has(iface))) {
        kind = "InterfaceType";
        entry = iface;
      }
    }
    if (entry) {
      if (
        !fields.length ||
        kind === "ArgsType" ||
        (visible && !visible.has(entry))
      ) {
        break;
      }
      if (!entry.properties) {
        compileDeclarations([entry]);
      }
      fields.unshift(entry.properties ?? []);
      if (entry.interfaces) {
        interfaces.push(entry);
      }
      isOneOf ??= entry.isOneOf;
    } else {
      if (Object.values(typeRegistrations).some((lookup) => lookup(parent))) {
        break;
      }
      const own: ObjectTypeMetadata = { target: parent, name: parent.name };
      compileDeclarations([own]);
      fields.unshift(own.properties ?? []);
    }
  }
  if (!fields.length) {
    return item;
  }
  return {
    ...item,
    isOneOf,
    properties: mergeInheritedFields([...fields, item.properties ?? []]),
    interfaces: interfaces.length
      ? () => [
          ...new Set([
            ...getInterfacesArray(item.interfaces),
            ...interfaces.flatMap((parent) =>
              getInterfacesArray(parent.interfaces),
            ),
          ]),
        ]
      : item.interfaces,
  };
}
