import type { Abstract } from "@nestjs/common";
import { Injectable, Logger, Type } from "@nestjs/common";
import { isFunction } from "@nestjs/common/utils/shared.utils.js";
import { ModulesContainer } from "@nestjs/core";
import {
  getIntrospectionQuery,
  graphql,
  GraphQLSchema,
  specifiedDirectives,
} from "graphql";

import {
  SCALAR_NAME_METADATA,
  SCALAR_TYPE_METADATA,
} from "../graphql.constants.js";
import type { BuildSchemaOptions } from "../interfaces/build-schema-options.interface.js";
import type { ScalarsTypeMap } from "../interfaces/scalars-type-map.interface.js";
import { createScalarType } from "../utils/create-scalar-type.util.js";
import { getGraphQLFeatures } from "../utils/get-graphql-features.util.js";
import { SchemaGenerationError } from "./errors/schema-generation.error.js";
import { MutationTypeFactory } from "./factories/mutation-type.factory.js";
import { QueryTypeFactory } from "./factories/query-type.factory.js";
import { SubscriptionTypeFactory } from "./factories/subscription-type.factory.js";
import { LazyMetadataStorage } from "./storages/lazy-metadata.storage.js";
import {
  TypeMetadataStorage,
  TypeMetadataStorageHost,
} from "./storages/type-metadata.storage.js";
import { TypeDefinitionsGenerator } from "./type-definitions.generator.js";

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

  async create(
    resolvers: Abstract<object>[],
    scalarsOrOptions: Abstract<object>[] | BuildSchemaOptions = [],
    options: BuildSchemaOptions = {},
  ): Promise<GraphQLSchema> {
    if (Array.isArray(scalarsOrOptions)) {
      const scalarsMap = [...(options.scalarsMap ?? [])];
      for (const scalar of scalarsOrOptions) {
        this.addScalarTypeByClassRef(scalar as Type<unknown>, scalarsMap);
      }
      options = { ...options, scalarsMap };
    } else {
      options = scalarsOrOptions;
    }

    const host = TypeMetadataStorageHost.current();
    const build = () => this.buildSchema(resolvers, options);
    return host && !host.hasCompiledSchema()
      ? await build()
      : await TypeMetadataStorageHost.run(build);
  }

  private async buildSchema(
    resolvers: Abstract<object>[],
    options: BuildSchemaOptions,
  ) {
    const features = getGraphQLFeatures(this.modulesContainer);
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
      const instance = new classRef() as Parameters<typeof createScalarType>[1];
      const type =
        (isFunction(scalarTypeMetadata) ? scalarTypeMetadata() : undefined) ??
        classRef;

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
