import type { Type } from "@nestjs/common";
import type { TypeMetadataStorage } from "@nestjs/graphql";
import { mergeInheritedFields } from "@nestjs/graphql/dist/schema-builder/helpers/merge-inherited-fields.helper.js";
import type { ObjectTypeMetadata } from "@nestjs/graphql/dist/schema-builder/metadata/object-type.metadata.js";
import { getInterfacesArray } from "@nestjs/graphql/dist/schema-builder/utils/get-interfaces-array.util.js";

import { typeRegistrations } from "../constants/type-registrations.constants.js";

/**
 * Fills gaps in Nest's native inheritance chain without registering or constructing a mixin.
 * @param item - Metadata of the decorated child.
 * @param declaration - The child's category and original inheritance options.
 * @param compile - Nest's compiler for a class's own field declarations.
 */
export function inheritMixinFields(
  item: ObjectTypeMetadata,
  declaration: Pick<ObjectTypeMetadata, "interfaces" | "isOneOf"> & {
    kind: keyof typeof typeRegistrations;
  },
  compile: typeof TypeMetadataStorage.compileClassMetadata,
): void {
  const ancestors: ObjectTypeMetadata[] = [];
  const interfaces: ObjectTypeMetadata[] = [];
  let { kind } = declaration;
  let hasMixin = false;
  let isOneOf = declaration.isOneOf;
  for (
    let parent = Object.getPrototypeOf(item.target) as Type;
    parent.prototype;
    parent = Object.getPrototypeOf(parent) as Type
  ) {
    let registration: ObjectTypeMetadata | undefined =
      typeRegistrations[kind](parent);
    if (!registration && kind === "ObjectType") {
      registration = typeRegistrations.InterfaceType(parent);
      if (registration) {
        kind = "InterfaceType";
      }
    }
    if (
      !registration &&
      Object.values(typeRegistrations).some((lookup) => lookup(parent))
    ) {
      break;
    }
    if (!registration) {
      hasMixin = true;
    }
    if (registration?.interfaces) {
      interfaces.push(registration);
    }
    isOneOf ??= registration?.isOneOf;
    ancestors.unshift({ target: parent, name: parent.name });
  }
  item.interfaces = declaration.interfaces;
  item.isOneOf = declaration.isOneOf;
  if (!hasMixin) {
    return;
  }

  compile(ancestors);
  const inherited = mergeInheritedFields(
    ancestors.map((ancestor) => ancestor.properties ?? []),
  );
  // Nest writes inferred defaults into field options. A sibling can initialize
  // the same mixin property to a different value in its own constructor.
  item.properties = mergeInheritedFields([
    inherited.map((field) => ({ ...field, options: { ...field.options } })),
    item.properties ?? [],
  ]);
  if (kind === "InputType") {
    item.isOneOf = isOneOf;
  }
  if (interfaces.length) {
    item.interfaces = () => [
      ...new Set([
        ...getInterfacesArray(declaration.interfaces),
        ...interfaces.flatMap((parent) =>
          getInterfacesArray(parent.interfaces),
        ),
      ]),
    ];
  }
}
