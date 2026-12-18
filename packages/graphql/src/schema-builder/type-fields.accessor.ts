import type { Abstract } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import {
  GraphQLFieldResolver,
  GraphQLInputFieldConfigMap,
  GraphQLInputObjectType,
  GraphQLInterfaceType,
  GraphQLObjectType,
  GraphQLOutputType,
} from "graphql";

import type { InterfaceMetadata } from "./interfaces/interface-metadata.interface.js";
import type { ObjectTypeMetadata } from "./interfaces/object-type-metadata.interface.js";
import type { PropertyMetadata } from "./interfaces/property-metadata.interface.js";
import { TypeMetadataStorage } from "./storages/type-metadata.storage.js";
import { cloneGraphQLValue } from "./utils/clone-graphql-value.util.js";
import { getInterfacesArray } from "./utils/get-interfaces-array.util.js";

@Injectable()
export class TypeFieldsAccessor {
  extractFromInputType(
    gqlType: GraphQLInputObjectType,
  ): GraphQLInputFieldConfigMap {
    const fieldsMap = gqlType.getFields();
    const fieldsConfig: GraphQLInputFieldConfigMap = {};

    for (const key in fieldsMap) {
      const targetField = fieldsMap[key];
      fieldsConfig[key] = {
        type: targetField.type,
        description: targetField.description,
        deprecationReason: targetField.deprecationReason,
        default: targetField.default,
        astNode: targetField.astNode,
        extensions: targetField.extensions,
      };
    }
    return fieldsConfig;
  }

  /**
   * Returns the properties declared by the interfaces that a type implements.
   * Each interface is visited once, after the interfaces it implements, so
   * that the declaration closest to the type comes last and wins. Interfaces
   * that the parent type already implements are skipped: their fields are
   * inherited with the parent's, which may declare them again.
   *
   * The fields that an interface inherits from the parent types of its class
   * (e.g. an object type it extends) come first, for the fields that neither
   * the type, its parent type nor the interfaces declare. `isSchemaType`
   * tells which parent classes are types of the schema being generated.
   * @param metadata Declaration metadata.
   * @param parent Parent type.
   * @param isSchemaType Checks whether the class participates in the schema.
   * @returns Fields contributed by implemented interfaces.
   */
  getInterfaceProperties(
    metadata: ObjectTypeMetadata | InterfaceMetadata,
    parent: GraphQLInterfaceType | GraphQLObjectType | undefined,
    isSchemaType: (target: Abstract<object>) => boolean,
  ): PropertyMetadata[] {
    const inheritedInterfaces = new Set(
      (parent?.getInterfaces() ?? []).map(({ name }) => name),
    );
    const interfaces = this.getRecursiveInterfaces(metadata).filter(
      ({ name }) => !inheritedInterfaces.has(name),
    );
    const properties = interfaces.flatMap(({ properties }) => properties ?? []);
    const declaredFields = new Set([
      ...Object.keys(parent?.getFields() ?? {}),
      ...properties
        .concat(metadata.properties ?? [])
        .map(({ schemaName }) => schemaName),
    ]);
    const inheritedProperties = interfaces
      .flatMap(({ target }) =>
        this.getParentTypeProperties(target, isSchemaType),
      )
      .filter(({ schemaName }) => !declaredFields.has(schemaName));
    return inheritedProperties.concat(properties);
  }

  createFieldResolver(
    field: PropertyMetadata,
    type: GraphQLOutputType,
  ): GraphQLFieldResolver<Record<string, unknown>, unknown> | undefined {
    const { name, schemaName, options } = field;
    if (name === schemaName && options.defaultValue === undefined) {
      return undefined;
    }
    return (source, args, context, info) => {
      const value = source[name];
      if (typeof value === "function") {
        return value.call(source, args, context, info);
      }
      return value === undefined
        ? cloneGraphQLValue(options.defaultValue, type)
        : value;
    };
  }

  /**
   * Returns the properties declared by the parent types of a class, the most
   * distant first. The lookup stops at the first parent class that is not a
   * type of the schema, as the parent lookup of the type factories does.
   * @param target Class or prototype declaring the member.
   * @param isSchemaType Checks whether the class participates in the schema.
   * @returns Fields inherited from the parent type.
   */
  private getParentTypeProperties(
    target: Abstract<object>,
    isSchemaType: (target: Abstract<object>) => boolean,
  ): PropertyMetadata[] {
    const properties: PropertyMetadata[] = [];
    for (
      let parent = Object.getPrototypeOf(target);
      parent?.prototype && isSchemaType(parent);
      parent = Object.getPrototypeOf(parent)
    ) {
      const parentMetadata =
        TypeMetadataStorage.getObjectTypeMetadataByTarget(parent) ??
        TypeMetadataStorage.getInterfaceMetadataByTarget(parent);
      properties.unshift(...(parentMetadata?.properties ?? []));
    }
    return properties;
  }

  private getRecursiveInterfaces(
    metadata: ObjectTypeMetadata | InterfaceMetadata,
    visited = new Set<InterfaceMetadata>(),
  ): InterfaceMetadata[] {
    const interfaces: InterfaceMetadata[] = [];
    for (const target of getInterfacesArray(metadata.interfaces)) {
      const item = TypeMetadataStorage.getInterfaceMetadataByTarget(target);
      if (!item || visited.has(item)) {
        continue;
      }
      visited.add(item);
      interfaces.push(...this.getRecursiveInterfaces(item, visited), item);
    }
    return interfaces;
  }
}
