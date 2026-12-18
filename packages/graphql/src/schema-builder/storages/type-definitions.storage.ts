import type { Abstract } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import {
  GraphQLEnumType,
  GraphQLInputObjectType,
  GraphQLInterfaceType,
  GraphQLNamedType,
  GraphQLObjectType,
  GraphQLUnionType,
} from "graphql";

import { AmbiguousOutputTypeNameError } from "../errors/ambiguous-output-type-name.error.js";
import { GeneratedObjectTypes } from "../generated-object-types.js";
import type { EnumDefinition } from "../interfaces/enum-definition.interface.js";
import type { InputTypeDefinition } from "../interfaces/input-type-definition.interface.js";
import type { InterfaceTypeDefinition } from "../interfaces/interface-type-definition.interface.js";
import type { ObjectTypeDefinition } from "../interfaces/object-type-definition.interface.js";
import type { UnionDefinition } from "../interfaces/union-definition.interface.js";
import type { GqlInputType } from "../types/gql-input-type.type.js";
import type { GqlInputTypeKey } from "../types/gql-input-type-key.type.js";
import type { GqlOutputType } from "../types/gql-output-type.type.js";
import type { GqlOutputTypeKey } from "../types/gql-output-type-key.type.js";

@Injectable()
export class TypeDefinitionsStorage {
  private readonly interfaceTypeDefinitions = new Map<
    Abstract<object>,
    InterfaceTypeDefinition
  >();
  private readonly enumTypeDefinitions = new Map<object, EnumDefinition>();
  private readonly unionTypeDefinitions = new Map<symbol, UnionDefinition>();
  private readonly objectTypeDefinitions = new Map<
    Abstract<object>,
    ObjectTypeDefinition
  >();
  private readonly inputTypeDefinitions = new Map<
    Abstract<object>,
    InputTypeDefinition
  >();
  private generatedObjectTypes = new GeneratedObjectTypes();
  private readonly outputTypesByName = new Map<string, GqlOutputType>();
  private readonly ambiguousOutputTypeNames = new Set<string>();
  private readonly rootTypesByName = new Map<string, GraphQLObjectType>();
  private inputTypeDefinitionsLinks?: Map<GqlInputTypeKey, GqlInputType>;
  private outputTypeDefinitionsLinks?: Map<GqlOutputTypeKey, GqlOutputType>;

  /**
   * GraphQL follows fields and union members. Only explicit additions need roots.
   * @param types Registered types.
   * @returns Types explicitly registered by application features.
   */
  getFeatureTypes(types: ReadonlySet<object | symbol>): GraphQLNamedType[] {
    const result: GraphQLNamedType[] = [];
    for (const target of types) {
      if (typeof target === "symbol") {
        const union = this.getUnionBySymbol(target);
        if (union) {
          result.push(union.type);
        }
      } else if (typeof target === "function") {
        for (const definition of [
          this.getObjectTypeByTarget(target),
          this.getInterfaceByTarget(target),
          this.getInputTypeByTarget(target),
        ]) {
          if (definition && !definition.isAbstract) {
            result.push(definition.type);
          }
        }
      }
    }
    // Enum registration defines how to resolve a field. Only explicitly listed
    // types are roots, so disabled features do not publish their catalogs.
    for (const { enumRef, type } of this.enumTypeDefinitions.values()) {
      if (types.has(enumRef)) {
        result.push(type);
      }
    }
    return result;
  }

  addEnums(enumDefs: EnumDefinition[]) {
    enumDefs.forEach((item) =>
      this.enumTypeDefinitions.set(item.enumRef, item),
    );
  }

  addUnions(unionDefs: UnionDefinition[]) {
    unionDefs.forEach((item) => this.unionTypeDefinitions.set(item.id, item));
  }

  getUnionBySymbol(key: symbol): UnionDefinition | undefined {
    return this.unionTypeDefinitions.get(key);
  }

  addInterfaces(interfaceDefs: InterfaceTypeDefinition[]) {
    interfaceDefs.forEach((item) =>
      this.interfaceTypeDefinitions.set(item.target, item),
    );
  }

  getInterfaceByTarget(
    type: Abstract<object>,
  ): InterfaceTypeDefinition | undefined {
    return this.interfaceTypeDefinitions.get(type);
  }

  addInputTypes(inputDefs: InputTypeDefinition[]) {
    inputDefs.forEach((item) =>
      this.inputTypeDefinitions.set(item.target, item),
    );
  }

  getInputTypeByTarget(
    type: Abstract<object>,
  ): InputTypeDefinition | undefined {
    return this.inputTypeDefinitions.get(type);
  }

  addObjectTypes(objectDefs: ObjectTypeDefinition[]) {
    objectDefs.forEach((item) => {
      this.objectTypeDefinitions.set(item.target, item);
      this.generatedObjectTypes.add(item);
    });
  }

  /**
   * Returns the object types of the schema being generated. Unlike the other
   * lookups, the returned collection is not emptied by `clear()`, so the
   * "resolveType" functions of a schema keep reading the types of that schema.
   * @returns Access to the generated object types.
   */
  getGeneratedObjectTypes(): GeneratedObjectTypes {
    return this.generatedObjectTypes;
  }

  getObjectTypeByTarget(
    type: Abstract<object>,
  ): ObjectTypeDefinition | undefined {
    return this.objectTypeDefinitions.get(type);
  }

  /**
   * Registers a generated root type (e.g. "Query") so that fields can
   * reference it by name, for example `@Field(() => 'Query')`.
   * @param type GraphQL type of the value.
   */
  addRootType(type: GraphQLObjectType) {
    this.rootTypesByName.set(type.name, type);
  }

  getInputTypeAndExtract(
    key: GqlInputTypeKey,
  ): GraphQLInputObjectType | GraphQLEnumType | undefined {
    this.inputTypeDefinitionsLinks ??= new Map<GqlInputTypeKey, GqlInputType>([
      ...this.enumTypeDefinitions.entries(),
      ...this.inputTypeDefinitions.entries(),
    ]);
    const definition = this.inputTypeDefinitionsLinks.get(key);
    if (definition) {
      return definition.type;
    }
    return;
  }

  getOutputTypeAndExtract(
    key: GqlOutputTypeKey,
  ):
    | GraphQLEnumType
    | GraphQLUnionType
    | GraphQLInterfaceType
    | GraphQLObjectType
    | undefined {
    if (!this.outputTypeDefinitionsLinks) {
      this.indexOutputTypesByName();
      this.outputTypeDefinitionsLinks = new Map<
        GqlOutputTypeKey,
        GqlOutputType
      >([
        ...this.objectTypeDefinitions.entries(),
        ...this.interfaceTypeDefinitions.entries(),
        ...this.enumTypeDefinitions.entries(),
        ...this.unionTypeDefinitions.entries(),
        ...this.outputTypesByName.entries(),
      ]);
    }
    if (this.ambiguousOutputTypeNames.has(key as string)) {
      throw new AmbiguousOutputTypeNameError(key as string);
    }
    const definition = this.outputTypeDefinitionsLinks.get(key);
    if (definition) {
      return definition.type;
    }
    return this.rootTypesByName.get(key as string);
  }

  /**
   * Indexes the registered output types by their GraphQL name so that fields
   * can reference them by name, for example `@Field(() => 'User')`.
   * Abstract types are not part of the schema and are therefore not indexed.
   * A name shared by multiple types is recorded as ambiguous so that a lookup
   * fails instead of silently resolving to the last registered type.
   */
  private indexOutputTypesByName() {
    const outputTypeDefs: GqlOutputType[] = [
      ...this.objectTypeDefinitions.values(),
      ...this.interfaceTypeDefinitions.values(),
      ...this.enumTypeDefinitions.values(),
      ...this.unionTypeDefinitions.values(),
    ];
    outputTypeDefs.forEach((item) => {
      if ("isAbstract" in item && item.isAbstract) {
        return;
      }
      const typeName = item.type.name;
      if (this.outputTypesByName.has(typeName)) {
        this.ambiguousOutputTypeNames.add(typeName);
      }
      this.outputTypesByName.set(typeName, item);
    });
  }

  /**
   * Clear all type definitions.
   * Used when generating multiple schemas with different module configurations.
   */
  clear() {
    this.interfaceTypeDefinitions.clear();
    this.enumTypeDefinitions.clear();
    this.unionTypeDefinitions.clear();
    this.objectTypeDefinitions.clear();
    this.inputTypeDefinitions.clear();
    // Replaced rather than cleared: the schemas generated so far keep theirs.
    this.generatedObjectTypes = new GeneratedObjectTypes();
    this.outputTypesByName.clear();
    this.ambiguousOutputTypeNames.clear();
    this.rootTypesByName.clear();
    this.inputTypeDefinitionsLinks = undefined;
    this.outputTypeDefinitionsLinks = undefined;
  }
}
