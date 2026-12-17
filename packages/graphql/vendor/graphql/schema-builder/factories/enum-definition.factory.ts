import { isDeepStrictEqual } from "node:util";
import { Injectable } from "@nestjs/common";
import { GraphQLEnumType, GraphQLEnumValueConfigMap } from "graphql";
import { GraphQLEnumOptions } from "../../interfaces/graphql-feature-options.interface.js";
import { getEnumMemberKeys } from "../helpers/get-enum-member-keys.helper.js";
import { AstDefinitionNodeFactory } from "./ast-definition-node.factory.js";

export interface EnumDefinition {
  enumRef: object;
  type: GraphQLEnumType;
}

@Injectable()
export class EnumDefinitionFactory {
  constructor(
    private readonly astDefinitionNodeFactory: AstDefinitionNodeFactory,
  ) {}

  createAll(options: GraphQLEnumOptions[]): EnumDefinition[] {
    const definitions = new Map<object, GraphQLEnumOptions>();
    for (const item of options) {
      const existing = definitions.get(item.type);
      // graphql-js serializes object-valued members by identity.
      if (
        existing &&
        (!isDeepStrictEqual(existing, item) ||
          Object.entries(item.values ?? {}).some(
            ([name, member]) =>
              !Object.is(member.value, existing.values?.[name]?.value),
          ))
      ) {
        throw new Error(
          `Conflicting GraphQL enum definitions for ${item.name}`,
        );
      }
      definitions.set(item.type, item);
    }
    return Array.from(definitions.values(), (item) => this.create(item));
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
        value: options.type[key],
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
