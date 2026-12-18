import { isDeepStrictEqual } from "node:util";

import { Injectable } from "@nestjs/common";
import { GraphQLEnumType, GraphQLEnumValueConfigMap } from "graphql";

import type { GraphQLEnumOptions } from "../../types/graphql-enum-options.type.js";
import type { EnumDefinition } from "../interfaces/enum-definition.interface.js";
import { getEnumMemberKeys } from "../utils/get-enum-member-keys.util.js";
import { AstDefinitionNodeFactory } from "./ast-definition-node.factory.js";

@Injectable()
export class EnumDefinitionFactory {
  constructor(
    private readonly astDefinitionNodeFactory: AstDefinitionNodeFactory,
  ) {}

  createAll(options: GraphQLEnumOptions[]): EnumDefinition[] {
    const groups = new Map<object, GraphQLEnumOptions[]>();
    for (const item of options) {
      const group = groups.get(item.type);
      if (group) {
        group.push(item);
      } else {
        groups.set(item.type, [item]);
      }
    }
    return Array.from(groups.values(), (group) =>
      this.create(this.merge(group)),
    );
  }

  private merge(group: GraphQLEnumOptions[]): GraphQLEnumOptions {
    const first = group[0];
    const conflict = (key?: string) =>
      new Error(
        `Conflicting GraphQL enum definitions for ${first.name}${key ? "." + key : ""}`,
      );
    if (!first.values) {
      if (group.some((item) => !isDeepStrictEqual(first, item))) {
        throw conflict();
      }
      return first;
    }

    const values: GraphQLEnumValueConfigMap = Object.create(null);
    const internalValues = new Set<unknown>();
    const { name, description, directives } = first;
    for (const item of group) {
      if (
        !item.values ||
        item.name !== name ||
        item.description !== description ||
        !isDeepStrictEqual(item.directives, directives)
      ) {
        throw conflict();
      }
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
      return first;
    }
    // Keep merged SDL independent of module import order.
    const keys = Object.keys(values).sort();
    return {
      ...first,
      values: Object.fromEntries(keys.map((key) => [key, values[key]])),
    };
  }

  private create(options: GraphQLEnumOptions): EnumDefinition {
    return {
      enumRef: options.type,
      type: new GraphQLEnumType({
        name: options.name,
        description: options.description,
        values: options.values ?? this.getEnumValues(options),
        astNode: this.astDefinitionNodeFactory.createEnumTypeNode(
          options.name,
          options.directives,
        ),
      }),
    };
  }

  private getEnumValues(
    options: GraphQLEnumOptions,
  ): GraphQLEnumValueConfigMap {
    const values: GraphQLEnumValueConfigMap = Object.create(null);
    for (const key of getEnumMemberKeys(
      options.type as Record<string, unknown>,
    )) {
      const member = options.valuesMap?.[key];
      values[key] = {
        value: (options.type as Record<string, unknown>)[key],
        description: member?.description,
        deprecationReason: member?.deprecationReason,
        astNode: this.astDefinitionNodeFactory.createEnumValueNode(
          key,
          member?.directives,
        ),
      };
    }
    return values;
  }
}
