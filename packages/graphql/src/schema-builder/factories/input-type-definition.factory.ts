import { Injectable, Type } from "@nestjs/common";
import { isUndefined } from "@nestjs/common/utils/shared.utils.js";
import {
  GraphQLInputFieldConfigMap,
  GraphQLInputObjectType,
  GraphQLOneOfDirective,
  InputObjectTypeDefinitionNode,
} from "graphql";

import type { BuildSchemaOptions } from "../../interfaces/build-schema-options.interface.js";
import type { ClassMetadata } from "../interfaces/class-metadata.interface.js";
import type { InputTypeDefinition } from "../interfaces/input-type-definition.interface.js";
import { TypeDefinitionsStorage } from "../storages/type-definitions.storage.js";
import { TypeMetadataStorage } from "../storages/type-metadata.storage.js";
import { TypeFieldsAccessor } from "../type-fields.accessor.js";
import { createDefaultInput } from "../utils/create-default-input.util.js";
import { getDefaultValue } from "../utils/get-default-value.util.js";
import { mergeInheritedFields } from "../utils/merge-inherited-fields.util.js";
import { AstDefinitionNodeFactory } from "./ast-definition-node.factory.js";
import { InputTypeFactory } from "./input-type.factory.js";

@Injectable()
export class InputTypeDefinitionFactory {
  constructor(
    private readonly typeDefinitionsStorage: TypeDefinitionsStorage,
    private readonly inputTypeFactory: InputTypeFactory,
    private readonly typeFieldsAccessor: TypeFieldsAccessor,
    private readonly astDefinitionNodeFactory: AstDefinitionNodeFactory,
  ) {}

  public create(
    metadata: ClassMetadata,
    options: BuildSchemaOptions,
  ): InputTypeDefinition {
    /**
     * AST node has to be manually created in order to define directives
     * (more on this topic here: https://github.com/graphql/graphql-js/issues/1343)
     */
    const astNode = this.astDefinitionNodeFactory.createInputObjectTypeNode(
      metadata.name,
      metadata.directives,
    );
    return {
      target: metadata.target,
      isAbstract: metadata.isAbstract ?? false,
      type: new GraphQLInputObjectType({
        name: metadata.name,
        description: metadata.description,
        isOneOf: this.isOneOf(metadata, astNode),
        fields: this.generateFields(metadata, options),
        astNode,
        extensions: metadata.extensions,
      }),
    };
  }

  /**
   * A derived input type inherits the fields of its parent input types and,
   * with them, the rule that exactly one of them is set: the nearest class
   * that sets the "isOneOf" option decides. The "@oneOf" directive (applied
   * with, and inherited like, any other `@Directive()`) has the same effect,
   * as graphql-js only reads it off the AST when it builds a schema from SDL.
   * @param metadata Declaration metadata.
   * @param astNode Schema syntax node.
   * @returns Whether the input type accepts exactly one field.
   */
  private isOneOf(
    metadata: ClassMetadata,
    astNode: InputObjectTypeDefinitionNode | undefined,
  ): boolean | undefined {
    const hasOneOfDirective = !!astNode?.directives?.some(
      (directive) => directive.name.value === GraphQLOneOfDirective.name,
    );
    if (hasOneOfDirective) {
      return true;
    }
    return [metadata, ...this.getParentInputTypes(metadata)].find(
      (item) => !isUndefined(item.isOneOf),
    )?.isOneOf;
  }

  /**
   * Returns the input types the given one inherits its fields from, nearest
   * first (the chain stops at the first parent class that is not an input type).
   * @param metadata Declaration metadata.
   * @returns Input types inherited by this class.
   */
  private getParentInputTypes(metadata: ClassMetadata): ClassMetadata[] {
    const parents: ClassMetadata[] = [];
    let parent = TypeMetadataStorage.getInputTypeMetadataByTarget(
      Object.getPrototypeOf(metadata.target),
    );
    while (parent) {
      parents.push(parent);
      parent = TypeMetadataStorage.getInputTypeMetadataByTarget(
        Object.getPrototypeOf(parent.target),
      );
    }
    return parents;
  }

  /**
   * Schema names of the inherited fields of the properties the class
   * re-declares under another schema name. The nearest declaration of a
   * property wins, so these fields must not be inherited.
   * @param metadata Declaration metadata.
   * @returns Inherited fields replaced by this declaration.
   */
  private getRedeclaredParentFields(metadata: ClassMetadata): string[] {
    const ownSchemaNames = new Map(
      (metadata.properties ?? []).map((property) => [
        property.name,
        property.schemaName,
      ]),
    );
    const parentFields = mergeInheritedFields(
      this.getParentInputTypes(metadata)
        .reverse()
        .map((parent) => parent.properties ?? []),
    );
    return parentFields
      .filter(
        ({ name, schemaName }) =>
          ownSchemaNames.has(name) && ownSchemaNames.get(name) !== schemaName,
      )
      .map(({ schemaName }) => schemaName);
  }

  private generateFields(
    metadata: ClassMetadata,
    options: BuildSchemaOptions,
  ): () => GraphQLInputFieldConfigMap {
    const instance = new (metadata.target as Type)();
    const prototype = Object.getPrototypeOf(metadata.target);

    const getParentType = () => {
      const parentTypeDefinition =
        this.typeDefinitionsStorage.getInputTypeByTarget(prototype);
      return parentTypeDefinition ? parentTypeDefinition.type : undefined;
    };
    return () => {
      let fields: GraphQLInputFieldConfigMap = {};
      metadata.properties?.forEach((property) => {
        property.options.defaultValue = getDefaultValue(
          instance,
          property.options,
          property.name,
          metadata.name,
        );

        const typeRef = property.typeFn();
        const type = this.inputTypeFactory.create(
          property.name,
          typeRef,
          options,
          property.options,
        );
        fields[property.schemaName] = {
          description: property.description,
          type,
          default: createDefaultInput(property.options.defaultValue, type),
          deprecationReason: property.deprecationReason,
          /**
           * AST node has to be manually created in order to define directives
           * (more on this topic here: https://github.com/graphql/graphql-js/issues/1343)
           */
          astNode: this.astDefinitionNodeFactory.createInputValueNode(
            property.name,
            type,
            property.directives,
          ),
          extensions: property.extensions,
        };
      });

      if (!isUndefined(prototype.prototype)) {
        const parentClassRef = getParentType();
        if (parentClassRef) {
          const parentFields =
            this.typeFieldsAccessor.extractFromInputType(parentClassRef);
          this.getRedeclaredParentFields(metadata).forEach((schemaName) =>
            Reflect.deleteProperty(parentFields, schemaName),
          );
          fields = {
            ...parentFields,
            ...fields,
          };
        }
      }
      return fields;
    };
  }
}
