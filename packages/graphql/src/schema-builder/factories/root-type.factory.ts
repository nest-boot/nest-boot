import type { Abstract } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import { GraphQLFieldConfigMap, GraphQLObjectType } from "graphql";

import type { BuildSchemaOptions } from "../../interfaces/build-schema-options.interface.js";
import { MultipleFieldsWithSameNameError } from "../errors/multiple-fields-with-same-name.error.js";
import type { ResolverTypeMetadata } from "../interfaces/resolver-type-metadata.interface.js";
import { TypeDefinitionsStorage } from "../storages/type-definitions.storage.js";
import { TypeMetadataStorage } from "../storages/type-metadata.storage.js";
import { getFieldExtensions } from "../utils/get-field-extensions.util.js";
import { ArgsFactory } from "./args.factory.js";
import { AstDefinitionNodeFactory } from "./ast-definition-node.factory.js";
import { OutputTypeFactory } from "./output-type.factory.js";

@Injectable()
export class RootTypeFactory {
  constructor(
    private readonly typeDefinitionsStorage: TypeDefinitionsStorage,
    private readonly outputTypeFactory: OutputTypeFactory,
    private readonly argsFactory: ArgsFactory,
    private readonly astDefinitionNodeFactory: AstDefinitionNodeFactory,
  ) {}

  create(
    resolvers: ReadonlySet<Abstract<object>>,
    options: BuildSchemaOptions,
  ) {
    const root = (name: string, metadata: ResolverTypeMetadata[]) => {
      const handlers = metadata.filter(({ target }) => resolvers.has(target));
      if (handlers.length) {
        return new GraphQLObjectType({
          name,
          fields: this.generateFields(handlers, options, name),
        });
      }
    };

    const mutation = root(
      "Mutation",
      TypeMetadataStorage.getMutationsMetadata(),
    );
    const query = root("Query", TypeMetadataStorage.getQueriesMetadata());
    if (query) {
      // Mutation payloads can reference the query root with @Field(() => "Query").
      this.typeDefinitionsStorage.addRootType(query);
    }
    return {
      mutation,
      query,
      subscription: root(
        "Subscription",
        TypeMetadataStorage.getSubscriptionsMetadata(),
      ),
    };
  }

  private generateFields(
    handlers: ResolverTypeMetadata[],
    options: BuildSchemaOptions,
    objectTypeName: string,
  ): GraphQLFieldConfigMap<unknown, unknown> {
    const fieldConfigMap: GraphQLFieldConfigMap<unknown, unknown> = {};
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

        const extensions = getFieldExtensions(type, handler);
        if (objectTypeName === "Mutation") {
          extensions.mutationComplexity = handler.mutationComplexity;
        }

        fieldConfigMap[key] = {
          type,
          args: this.argsFactory.create(handler.methodArgs ?? [], options),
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
          extensions,
        };
      });
    return fieldConfigMap;
  }
}
