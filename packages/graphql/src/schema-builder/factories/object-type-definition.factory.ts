import { Injectable } from "@nestjs/common";
import { GraphQLObjectType } from "graphql";

import type { BuildSchemaOptions } from "../../interfaces/build-schema-options.interface.js";
import type { ObjectTypeDefinition } from "../interfaces/object-type-definition.interface.js";
import type { ObjectTypeMetadata } from "../interfaces/object-type-metadata.interface.js";
import { setTypeTarget } from "../utils/set-type-target.util.js";
import { AstDefinitionNodeFactory } from "./ast-definition-node.factory.js";
import { OutputFieldsFactory } from "./output-fields.factory.js";

@Injectable()
export class ObjectTypeDefinitionFactory {
  constructor(
    private readonly outputFieldsFactory: OutputFieldsFactory,
    private readonly astDefinitionNodeFactory: AstDefinitionNodeFactory,
  ) {}

  create(
    metadata: ObjectTypeMetadata,
    options: BuildSchemaOptions,
  ): ObjectTypeDefinition {
    const type = new GraphQLObjectType({
      name: metadata.name,
      description: metadata.description,
      astNode: this.astDefinitionNodeFactory.createObjectTypeNode(
        metadata.name,
        metadata.directives,
      ),
      extensions:
        metadata.complexity === undefined
          ? metadata.extensions
          : { ...metadata.extensions, complexity: metadata.complexity },
      ...this.outputFieldsFactory.create(metadata, options),
    });
    setTypeTarget(type, metadata.target);
    return {
      target: metadata.target,
      isAbstract: metadata.isAbstract ?? false,
      type,
    };
  }
}
