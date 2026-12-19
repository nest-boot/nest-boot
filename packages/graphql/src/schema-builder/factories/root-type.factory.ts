import type { Abstract } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import { GraphQLFieldConfigMap, GraphQLObjectType } from "graphql";

import type { BuildSchemaOptions } from "../../interfaces/build-schema-options.interface.js";
import { MultipleFieldsWithSameNameError } from "../errors/multiple-fields-with-same-name.error.js";
import type { ResolverTypeMetadata } from "../interfaces/resolver-type-metadata.interface.js";
import type { FieldsFactory } from "../types/fields-factory.type.js";
import { getFieldExtensions } from "../utils/get-field-extensions.util.js";
import { ArgsFactory } from "./args.factory.js";
import { AstDefinitionNodeFactory } from "./ast-definition-node.factory.js";
import { OutputTypeFactory } from "./output-type.factory.js";

@Injectable()
export class RootTypeFactory {
  constructor(
    private readonly outputTypeFactory: OutputTypeFactory,
    private readonly argsFactory: ArgsFactory,
    private readonly astDefinitionNodeFactory: AstDefinitionNodeFactory,
  ) {}

  public create(
    typeRefs: Abstract<object>[],
    resolversMetadata: ResolverTypeMetadata[],
    objectTypeName: "Subscription" | "Mutation" | "Query",
    options: BuildSchemaOptions,
    fieldsFactory: FieldsFactory = (handlers) =>
      this.generateFields(handlers, options, objectTypeName),
  ): GraphQLObjectType | undefined {
    const handlers = typeRefs
      ? resolversMetadata.filter((query) => typeRefs.includes(query.target))
      : resolversMetadata;

    if (handlers.length === 0) {
      return;
    }
    return new GraphQLObjectType({
      name: objectTypeName,
      fields: fieldsFactory(handlers, options),
    });
  }

  generateFields<T = any, U = any>(
    handlers: ResolverTypeMetadata[],
    options: BuildSchemaOptions,
    objectTypeName: string,
  ): GraphQLFieldConfigMap<T, U> {
    const fieldConfigMap: GraphQLFieldConfigMap<T, U> = {};
    const declaringClassByKey = new Map<string, Abstract<object>>();

    handlers
      .filter((handler) => !handler.classMetadata?.isAbstract)
      .forEach((handler) => {
        const type = this.outputTypeFactory.create(
          handler.methodName,
          handler.typeFn(),
          options,
          handler.returnTypeOptions,
        );

        const key = handler.schemaName;

        if (fieldConfigMap[key] && options.noDuplicatedFields) {
          throw new MultipleFieldsWithSameNameError(key, objectTypeName);
        }
        // As at run time, the most derived declaration of a field wins,
        // whatever the order the handlers were registered in.
        const declaringClass = handler.declaredOn ?? handler.target;
        const keptClass = declaringClassByKey.get(key);
        if (
          keptClass &&
          Object.prototype.isPrototypeOf.call(declaringClass, keptClass)
        ) {
          return;
        }
        declaringClassByKey.set(key, declaringClass);

        fieldConfigMap[key] = {
          type,
          args: this.argsFactory.create(handler.methodArgs ?? [], options),
          resolve: undefined,
          description: handler.description,
          deprecationReason: handler.deprecationReason,
          /**
           * AST node has to be manually created in order to define directives
           * (more on this topic here: https://github.com/graphql/graphql-js/issues/1343)
           */
          astNode: this.astDefinitionNodeFactory.createFieldNode(
            key,
            type,
            handler.directives,
          ),
          extensions: getFieldExtensions(type, handler),
        };
      });
    return fieldConfigMap;
  }
}
