import type { Abstract } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import {
  GraphQLAbstractType,
  GraphQLInterfaceType,
  GraphQLResolveInfo,
  GraphQLSchema,
  isInterfaceType,
} from "graphql";

import type { BuildSchemaOptions } from "../../interfaces/build-schema-options.interface.js";
import { ReturnTypeCannotBeResolvedError } from "../errors/return-type-cannot-be-resolved.error.js";
import type { InterfaceMetadata } from "../interfaces/interface-metadata.interface.js";
import type { InterfaceTypeDefinition } from "../interfaces/interface-type-definition.interface.js";
import { TypeDefinitionsStorage } from "../storages/type-definitions.storage.js";
import { TypeMetadataStorage } from "../storages/type-metadata.storage.js";
import { getInterfacesArray } from "../utils/get-interfaces-array.util.js";
import { getMostDerivedType } from "../utils/get-most-derived-type.util.js";
import { setTypeTarget } from "../utils/set-type-target.util.js";
import { AstDefinitionNodeFactory } from "./ast-definition-node.factory.js";
import { OutputFieldsFactory } from "./output-fields.factory.js";
import { ResolveTypeFactory } from "./resolve-type.factory.js";

@Injectable()
export class InterfaceDefinitionFactory {
  constructor(
    private readonly resolveTypeFactory: ResolveTypeFactory,
    private readonly typeDefinitionsStorage: TypeDefinitionsStorage,
    private readonly outputFieldsFactory: OutputFieldsFactory,
    private readonly astDefinitionNodeFactory: AstDefinitionNodeFactory,
  ) {}

  public create(
    metadata: InterfaceMetadata,
    options: BuildSchemaOptions,
  ): InterfaceTypeDefinition {
    const resolveType = this.createResolveTypeFn(metadata, () => type);
    const type = new GraphQLInterfaceType({
      name: metadata.name,
      description: metadata.description,
      ...this.outputFieldsFactory.create(metadata, options),
      resolveType,
      /**
       * AST node has to be manually created in order to define directives
       * (more on this topic here: https://github.com/graphql/graphql-js/issues/1343)
       */
      astNode: this.astDefinitionNodeFactory.createInterfaceTypeNode(
        metadata.name,
        metadata.directives,
      ),
      extensions: metadata.extensions,
    });
    setTypeTarget(type, metadata.target);
    return {
      target: metadata.target,
      isAbstract: metadata.isAbstract ?? false,
      type,
    };
  }

  private createResolveTypeFn(
    metadata: InterfaceMetadata,
    getInterfaceType: () => GraphQLInterfaceType,
  ) {
    // The object types of the schema being generated. They stay readable at
    // run time after the storage is cleared to generate another schema, and
    // unlike the metadata of every object type in the process, they do not
    // include classes outside the schema that share a name with its types
    // (see `GraphQLSchemaFactory.create()`).
    const generatedObjectTypes =
      this.typeDefinitionsStorage.getGeneratedObjectTypes();
    const implementedTypes = TypeMetadataStorage.getObjectTypesMetadata()
      .filter((objectType) => {
        const interfaces = getInterfacesArray(objectType.interfaces);
        return interfaces.includes(metadata.target);
      })
      .map((objectType) => objectType.target);

    /**
     * The classes of the object types that implement the interface in the
     * schema being executed, which includes the subclasses that implement it
     * through their parent class only.
     */
    const possibleTypesBySchema = new WeakMap<
      GraphQLSchema,
      Abstract<object>[]
    >();
    const getPossibleTypes = (
      info?: GraphQLResolveInfo,
      abstractType?: GraphQLAbstractType,
    ) => {
      const definitions = generatedObjectTypes.getAll();
      const schema = info?.schema;
      if (definitions.length === 0 || !schema) {
        // Not generated as part of a schema
        return implementedTypes;
      }
      let possibleTypes = possibleTypesBySchema.get(schema);
      if (possibleTypes) {
        return possibleTypes;
      }
      // The interface may have been renamed by a schema transform, in which
      // case it is only found through the type being resolved, if passed
      // (graphql-jit does not pass it).
      const interfaceType = isInterfaceType(abstractType)
        ? abstractType
        : schema.getType(metadata.name);
      if (isInterfaceType(interfaceType)) {
        // The schema executed is usually a copy of the generated one (e.g.
        // rebuilt from its SDL), so its types are matched by name.
        const names = new Set(
          schema.getPossibleTypes(interfaceType).map(({ name }) => name),
        );
        possibleTypes = definitions
          .filter(({ type }) => names.has(type.name))
          .map(({ target }) => target);
      } else {
        const ownType = getInterfaceType();
        possibleTypes = definitions
          .filter(
            ({ type }) =>
              !!schema.getType(type.name) &&
              type.getInterfaces().includes(ownType),
          )
          .map(({ target }) => target);
      }
      possibleTypesBySchema.set(schema, possibleTypes);
      return possibleTypes;
    };

    return metadata.resolveType
      ? this.resolveTypeFactory.getResolveTypeFunction(metadata.resolveType)
      : (
          instance: any,
          _context: unknown,
          info?: GraphQLResolveInfo,
          abstractType?: GraphQLAbstractType,
        ) => {
          const target = getMostDerivedType(
            instance,
            getPossibleTypes(info, abstractType),
          );
          if (!target) {
            if (Reflect.has(instance, "__typename")) {
              return instance.__typename;
            }
            throw new ReturnTypeCannotBeResolvedError(metadata.name);
          }
          return generatedObjectTypes.getName(target);
        };
  }
}
