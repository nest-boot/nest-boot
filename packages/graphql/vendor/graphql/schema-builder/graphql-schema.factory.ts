import { Injectable, Logger, Type } from "@nestjs/common";
import { ModulesContainer } from "@nestjs/core";
import { isEmpty, isFunction } from "@nestjs/common/utils/shared.utils.js";
import {
  getIntrospectionQuery,
  graphql,
  GraphQLError,
  GraphQLSchema,
  specifiedDirectives,
  version as GraphQLPackageVersion,
} from "graphql";
import {
  SCALAR_NAME_METADATA,
  SCALAR_TYPE_METADATA,
} from "../graphql.constants.js";
import { getGraphQLFeatures } from "../graphql-feature.module.js";
import { BuildSchemaOptions, ScalarsTypeMap } from "../interfaces/index.js";
import { createScalarType } from "../utils/scalar-types.utils.js";
import { SchemaGenerationError } from "./errors/schema-generation.error.js";
import { MutationTypeFactory } from "./factories/mutation-type.factory.js";
import { completeDefaultValues } from "./helpers/complete-default-values.helper.js";
import { QueryTypeFactory } from "./factories/query-type.factory.js";
import { SubscriptionTypeFactory } from "./factories/subscription-type.factory.js";
import { LazyMetadataStorage } from "./storages/lazy-metadata.storage.js";
import {
  currentMetadata,
  withSchemaMetadata,
  TypeMetadataStorage,
} from "./storages/type-metadata.storage.js";
import { TypeDefinitionsGenerator } from "./type-definitions.generator.js";

/**
 * Internal options interface that extends BuildSchemaOptions with includeModules.
 * This is used internally by GraphQLSchemaBuilder to pass module filtering options.
 * @internal
 */
interface InternalBuildSchemaOptions extends BuildSchemaOptions {
  includeModules?: Function[];
}

@Injectable()
export class GraphQLSchemaFactory {
  private readonly logger = new Logger(GraphQLSchemaFactory.name);

  constructor(
    private readonly queryTypeFactory: QueryTypeFactory,
    private readonly mutationTypeFactory: MutationTypeFactory,
    private readonly subscriptionTypeFactory: SubscriptionTypeFactory,
    private readonly typeDefinitionsGenerator: TypeDefinitionsGenerator,
    private readonly modulesContainer: ModulesContainer,
  ) {}

  async create(resolvers: Function[]): Promise<GraphQLSchema>;
  async create(
    resolvers: Function[],
    scalarClasses: Function[],
  ): Promise<GraphQLSchema>;
  async create(
    resolvers: Function[],
    options: BuildSchemaOptions,
  ): Promise<GraphQLSchema>;
  async create(
    resolvers: Function[],
    scalarClasses: Function[],
    options: BuildSchemaOptions,
  ): Promise<GraphQLSchema>;
  async create(
    resolvers: Function[],
    scalarsOrOptions: Function[] | BuildSchemaOptions = [],
    options: BuildSchemaOptions = {},
  ): Promise<GraphQLSchema> {
    if (Array.isArray(scalarsOrOptions)) {
      this.assignScalarObjects(scalarsOrOptions, options);
    } else {
      options = scalarsOrOptions;
    }

    const host = currentMetadata();
    const build = () => this.buildSchema(resolvers, options);
    return host && !host.hasCompiledSchema()
      ? build()
      : withSchemaMetadata(build);
  }

  private async buildSchema(
    resolvers: Function[],
    options: InternalBuildSchemaOptions,
  ) {
    const features = getGraphQLFeatures(
      this.modulesContainer,
      options.includeModules,
    );
    const types = new Set(features.flatMap((feature) => feature.types ?? []));
    LazyMetadataStorage.loadSchema([...resolvers, ...types]);
    TypeMetadataStorage.compile(resolvers);
    const registered = this.typeDefinitionsGenerator.generate(
      options,
      features.flatMap((feature) => feature.enums ?? []),
      types,
    );

    const schema = new GraphQLSchema({
      mutation: this.mutationTypeFactory.create(resolvers, options),
      query: this.queryTypeFactory.create(resolvers, options),
      subscription: this.subscriptionTypeFactory.create(resolvers, options),
      types: [
        ...registered,
        ...(options.scalarsMap ?? []).map(({ scalar }) => scalar),
      ],
      directives: [...specifiedDirectives, ...(options.directives ?? [])],
    });
    completeDefaultValues(schema);
    this.typeDefinitionsGenerator.bindSchema(schema);

    if (!options.skipCheck) {
      const introspectionQuery = getIntrospectionQuery();
      const executionResult = await graphql({
        schema,
        source: introspectionQuery,
      });

      const errors = executionResult.errors;
      if (errors) {
        throw new SchemaGenerationError(errors);
      }
    }

    return schema;
  }

  private assignScalarObjects(
    scalars: Function[],
    options: BuildSchemaOptions,
  ) {
    if (isEmpty(scalars)) {
      return;
    }
    const scalarsMap = options.scalarsMap || [];
    scalars
      .filter((classRef) => classRef)
      .forEach((classRef) =>
        this.addScalarTypeByClassRef(classRef as Type<unknown>, scalarsMap),
      );

    options.scalarsMap = scalarsMap;
  }

  private addScalarTypeByClassRef(
    classRef: Type<unknown>,
    scalarsMap: ScalarsTypeMap[],
  ) {
    try {
      const scalarNameMetadata = Reflect.getMetadata(
        SCALAR_NAME_METADATA,
        classRef,
      );
      const scalarTypeMetadata = Reflect.getMetadata(
        SCALAR_TYPE_METADATA,
        classRef,
      );
      if (!scalarNameMetadata) {
        return;
      }
      const instance = new classRef();
      const type =
        (isFunction(scalarTypeMetadata) && scalarTypeMetadata()) || classRef;

      scalarsMap.push({
        type,
        scalar: createScalarType(scalarNameMetadata, instance),
      });
    } catch {
      this.logger.error(
        `Cannot generate a GraphQLScalarType for "${classRef.name}" scalar. Make sure to put any initialization logic in the lifecycle hooks instead of a constructor.`,
      );
    }
  }
}
