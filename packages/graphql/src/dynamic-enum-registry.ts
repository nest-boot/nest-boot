import { MapperKind, mapSchema, pruneSchema } from "@graphql-tools/utils";
import { Injectable } from "@nestjs/common";
import { type BuildSchemaOptions, TypeMetadataStorage } from "@nestjs/graphql";
import {
  GraphQLEnumType,
  type GraphQLEnumValueConfigMap,
  type GraphQLScalarType,
  type GraphQLSchema,
} from "graphql";

import { GraphQLSchemaTransformer } from "./graphql-schema-transformer.js";

/** Resolves dynamic enum declarations against the current Nest application. */
@Injectable()
export class DynamicEnumRegistry extends GraphQLSchemaTransformer {
  private readonly enums = new Map<string, GraphQLEnumType>();

  /**
   * Registers the complete set of members before Nest builds the schema.
   * @param type - A reference returned by createDynamicEnumType.
   * @param values - GraphQL names mapped to member configuration.
   * @throws {Error} If the enum was registered more than once.
   */
  register(type: GraphQLScalarType, values: GraphQLEnumValueConfigMap): void {
    const { name, description } = type;
    if (this.enums.has(name)) {
      throw new Error(`Duplicate dynamic enum registration: ${name}`);
    }
    this.enums.set(name, new GraphQLEnumType({ name, description, values }));
  }

  /**
   * Replaces the temporary scalars in both printed and executable schemas.
   * @param schema - Schema built by Nest.
   * @param options - Nest options identifying deliberately included orphaned types.
   * @returns The schema with application-specific enum types.
   * @throws {Error} If a referenced dynamic enum has no members.
   */
  override transform(
    schema: GraphQLSchema,
    options?: BuildSchemaOptions,
  ): GraphQLSchema {
    const declarations = Object.values(schema.getTypeMap()).filter(
      (type) => type.extensions.nestBootDynamicEnum,
    );
    if (!declarations.length) {
      return schema;
    }
    // Nest also collects types referenced by models in other applications.
    // Discard unreachable types only when a foreign declaration is present.
    if (declarations.some((type) => !this.enums.has(type.name))) {
      const orphans = new Set(options?.orphanedTypes);
      const keep = new Set<string>();
      if (orphans.size) {
        for (const entry of [
          ...TypeMetadataStorage.getObjectTypesMetadata(),
          ...TypeMetadataStorage.getInputTypesMetadata(),
          ...TypeMetadataStorage.getInterfacesMetadata(),
          ...TypeMetadataStorage.getEnumsMetadata(),
        ]) {
          if (orphans.has("ref" in entry ? entry.ref : entry.target)) {
            keep.add(entry.name);
          }
        }
      }
      schema = pruneSchema(schema, {
        skipPruning: (type) => keep.has(type.name),
      });
    }
    return mapSchema(schema, {
      [MapperKind.TYPE]: (type) => {
        if (!type.extensions.nestBootDynamicEnum) {
          return;
        }
        const registered = this.enums.get(type.name);
        if (!registered?.getValues().length) {
          throw new Error(
            `No members registered for dynamic enum ${type.name}`,
          );
        }
        return registered;
      },
    });
  }
}
