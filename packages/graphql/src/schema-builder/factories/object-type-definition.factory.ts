import type { Abstract } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import { isUndefined } from "@nestjs/common/utils/shared.utils.js";
import {
  GraphQLFieldConfigMap,
  GraphQLInterfaceType,
  GraphQLObjectType,
} from "graphql";

import type { BuildSchemaOptions } from "../../interfaces/build-schema-options.interface.js";
import { InterfaceNotRegisteredError } from "../errors/interface-not-registered.error.js";
import type { ObjectTypeDefinition } from "../interfaces/object-type-definition.interface.js";
import type { ObjectTypeMetadata } from "../interfaces/object-type-metadata.interface.js";
import type { PropertyMetadata } from "../interfaces/property-metadata.interface.js";
import { TypeDefinitionsStorage } from "../storages/type-definitions.storage.js";
import { TypeMetadataStorage } from "../storages/type-metadata.storage.js";
import { TypeFieldsAccessor } from "../type-fields.accessor.js";
import { getFieldExtensions } from "../utils/get-field-extensions.util.js";
import { getInterfacesArray } from "../utils/get-interfaces-array.util.js";
import { setTypeTarget } from "../utils/set-type-target.util.js";
import { ArgsFactory } from "./args.factory.js";
import { AstDefinitionNodeFactory } from "./ast-definition-node.factory.js";
import { OutputTypeFactory } from "./output-type.factory.js";

@Injectable()
export class ObjectTypeDefinitionFactory {
  constructor(
    private readonly typeDefinitionsStorage: TypeDefinitionsStorage,
    private readonly outputTypeFactory: OutputTypeFactory,
    private readonly typeFieldsAccessor: TypeFieldsAccessor,
    private readonly astDefinitionNodeFactory: AstDefinitionNodeFactory,
    private readonly argsFactory: ArgsFactory,
  ) {}

  public create(
    metadata: ObjectTypeMetadata,
    options: BuildSchemaOptions,
  ): ObjectTypeDefinition {
    const prototype = Object.getPrototypeOf(metadata.target);
    const getParentType = () => {
      const parentTypeDefinition =
        this.typeDefinitionsStorage.getObjectTypeByTarget(prototype) ??
        this.typeDefinitionsStorage.getInterfaceByTarget(prototype);
      return parentTypeDefinition ? parentTypeDefinition.type : undefined;
    };
    const definition: ObjectTypeDefinition = {
      target: metadata.target,
      isAbstract: metadata.isAbstract ?? false,
      interfaces: getInterfacesArray(metadata.interfaces),
      type: new GraphQLObjectType({
        name: metadata.name,
        description: metadata.description,
        /**
         * AST node has to be manually created in order to define directives
         * (more on this topic here: https://github.com/graphql/graphql-js/issues/1343)
         */
        astNode: this.astDefinitionNodeFactory.createObjectTypeNode(
          metadata.name,
          metadata.directives,
        ),
        extensions: metadata.extensions,
        interfaces: this.generateInterfaces(metadata, getParentType),
        fields: this.generateFields(metadata, options, getParentType),
      }),
    };
    setTypeTarget(definition.type, definition.target);
    return definition;
  }

  private generateInterfaces(
    metadata: ObjectTypeMetadata,
    getParentType: () => GraphQLObjectType | GraphQLInterfaceType | undefined,
  ) {
    const prototype = Object.getPrototypeOf(metadata.target);

    return () => {
      const interfaces: GraphQLInterfaceType[] = getInterfacesArray(
        metadata.interfaces,
      ).map((item: Abstract<object>) => {
        const definition =
          this.typeDefinitionsStorage.getInterfaceByTarget(item);
        if (!definition) {
          throw new InterfaceNotRegisteredError(metadata.name, item);
        }
        return definition.type;
      });
      if (!isUndefined(prototype)) {
        const parentClass = getParentType();
        if (!parentClass) {
          return interfaces;
        }
        const parentInterfaces = parentClass.getInterfaces?.() ?? [];
        return Array.from(new Set([...interfaces, ...parentInterfaces]));
      }
      return interfaces;
    };
  }

  private generateFields(
    metadata: ObjectTypeMetadata,
    options: BuildSchemaOptions,
    getParentType: () => GraphQLObjectType | GraphQLInterfaceType | undefined,
  ): () => GraphQLFieldConfigMap<any, any> {
    const prototype = Object.getPrototypeOf(metadata.target);

    return () => {
      let fields: GraphQLFieldConfigMap<any, any> = {};

      let properties: PropertyMetadata[] = [];
      if (metadata.interfaces) {
        properties = this.typeFieldsAccessor.getInterfaceProperties(
          metadata,
          getParentType(),
          (target) =>
            !!(
              this.typeDefinitionsStorage.getObjectTypeByTarget(target) ??
              this.typeDefinitionsStorage.getInterfaceByTarget(target)
            ),
        );
      }
      // With the metadata of the field resolver of a supertype it runs
      properties = properties
        .concat(metadata.properties ?? [])
        .map((field) =>
          TypeMetadataStorage.withBoundFieldResolver(metadata, field),
        );

      properties.forEach((field: PropertyMetadata) => {
        const type = this.outputTypeFactory.create(
          field.name,
          field.typeFn(),
          options,
          field.options,
        );
        const resolve = this.typeFieldsAccessor.createFieldResolver(
          field,
          type,
        );

        fields[field.schemaName] = {
          type,
          args: this.argsFactory.create(field.methodArgs ?? [], options),
          resolve,
          description: field.description,
          deprecationReason: field.deprecationReason,
          /**
           * AST node has to be manually created in order to define directives
           * (more on this topic here: https://github.com/graphql/graphql-js/issues/1343)
           */
          astNode: this.astDefinitionNodeFactory.createFieldNode(
            field.name,
            type,
            field.directives,
          ),
          extensions: getFieldExtensions(type, field),
        };
      });
      if (!isUndefined(prototype)) {
        const parent = getParentType();
        if (parent) {
          fields = {
            ...parent.toConfig().fields,
            ...fields,
          };
        }
      }

      return fields;
    };
  }
}
