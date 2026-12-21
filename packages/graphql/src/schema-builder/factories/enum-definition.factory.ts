import { isDeepStrictEqual } from "node:util";

import { Injectable } from "@nestjs/common";
import { GraphQLEnumType, GraphQLEnumValueConfigMap } from "graphql";

import {
  DYNAMIC_ENUM_TYPE_METADATA,
  ENUM_TYPE_METADATA,
} from "../../graphql.constants.js";
import type { GraphQLEnumOptions } from "../../interfaces/graphql-enum-options.interface.js";
import type { GraphQLEnumTypeOptions } from "../../interfaces/graphql-enum-type-options.interface.js";
import type { GraphQLFeatureOptions } from "../../interfaces/graphql-feature-options.interface.js";
import type { GraphQLStaticEnumOptions } from "../../interfaces/graphql-static-enum-options.interface.js";
import type { EnumDefinition } from "../interfaces/enum-definition.interface.js";
import { getEnumMemberKeys } from "../utils/get-enum-member-keys.util.js";
import { AstDefinitionNodeFactory } from "./ast-definition-node.factory.js";

@Injectable()
export class EnumDefinitionFactory {
  constructor(
    private readonly astDefinitionNodeFactory: AstDefinitionNodeFactory,
  ) {}

  createAll(
    entries: NonNullable<GraphQLFeatureOptions["enums"]>,
  ): EnumDefinition[] {
    const groups = new Map<object, EnumDefinition | GraphQLEnumOptions[]>();
    for (const entry of entries) {
      if (!this.isDynamic(entry)) {
        const ref =
          entry.type && typeof entry.type === "object" ? entry.type : entry;
        if (Reflect.hasOwnMetadata(DYNAMIC_ENUM_TYPE_METADATA, ref)) {
          throw new Error(
            "Register dynamic GraphQL enums with { type, values }.",
          );
        }
        if (!groups.has(entry)) {
          groups.set(entry, this.createStatic(entry));
        }
        continue;
      }
      const group = groups.get(entry.type);
      if (Array.isArray(group)) {
        group.push(entry);
      } else {
        groups.set(entry.type, [entry]);
      }
    }
    return Array.from(groups.values(), (group) => {
      if (!Array.isArray(group)) {
        return group;
      }
      const { type } = group[0];
      const metadata: GraphQLEnumTypeOptions | undefined =
        type && typeof type === "object"
          ? Reflect.getOwnMetadata(DYNAMIC_ENUM_TYPE_METADATA, type)
          : undefined;
      if (!metadata) {
        throw new Error(
          "Use the reference returned by createDynamicEnumType() for dynamic GraphQL enums.",
        );
      }
      return this.create(type, metadata, this.merge(metadata.name, group));
    });
  }

  private isDynamic(
    entry: GraphQLEnumOptions | Record<string, string | number>,
  ): entry is GraphQLEnumOptions {
    return typeof entry.values === "object" && entry.values !== null;
  }

  private merge(
    name: string,
    group: GraphQLEnumOptions[],
  ): GraphQLEnumValueConfigMap {
    const conflict = (key: string) =>
      new Error(`Conflicting GraphQL enum definitions for ${name}.${key}`);
    const values: GraphQLEnumValueConfigMap = Object.create(null);
    const internalValues = new Set<unknown>();
    for (const item of group) {
      for (const [key, member] of Object.entries(item.values)) {
        // graphql-js uses the member name only when the internal value is undefined.
        const normalized =
          member.value === undefined ? { ...member, value: key } : member;
        const existing = values[key];
        // graphql-js serializes object-valued members by identity.
        if (existing) {
          if (
            !Object.is(existing.value, normalized.value) ||
            !isDeepStrictEqual(existing, normalized)
          ) {
            throw conflict(key);
          }
          continue;
        }
        if (internalValues.has(normalized.value)) {
          throw conflict(key);
        }
        internalValues.add(normalized.value);
        values[key] = normalized;
      }
    }
    if (group.length === 1) {
      return group[0].values;
    }
    // Keep merged SDL independent of module import order.
    const keys = Object.keys(values).sort();
    return Object.fromEntries(keys.map((key) => [key, values[key]]));
  }

  private create(
    enumRef: object,
    { name, description, directives }: GraphQLEnumTypeOptions,
    values: GraphQLEnumValueConfigMap,
  ): EnumDefinition {
    return {
      enumRef,
      type: new GraphQLEnumType({
        name,
        description,
        values,
        astNode: this.astDefinitionNodeFactory.createEnumTypeNode(
          name,
          directives,
        ),
      }),
    };
  }

  private createStatic(type: Record<string, string | number>): EnumDefinition {
    const metadata: GraphQLStaticEnumOptions<typeof type> | undefined =
      Reflect.getOwnMetadata(ENUM_TYPE_METADATA, type);
    if (!metadata) {
      throw new Error(
        "Call describeEnumType() in the enum file and pass the enum directly to GraphQLModule.forFeature().",
      );
    }
    const { valuesMap } = metadata;
    const values: GraphQLEnumValueConfigMap = Object.create(null);
    for (const key of getEnumMemberKeys(type)) {
      const member = valuesMap[key];
      values[key] = {
        value: type[key],
        description: member.description,
        deprecationReason: member.deprecationReason,
        astNode: this.astDefinitionNodeFactory.createEnumValueNode(
          key,
          member.directives,
        ),
      };
    }
    return this.create(type, metadata, values);
  }
}
