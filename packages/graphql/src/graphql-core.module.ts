import { ConfigModule, ConfigService } from "@nest-boot/config";
import { ApolloDriver } from "@nestjs/apollo";
import { Logger, Module } from "@nestjs/common";
import { APP_FILTER, DiscoveryModule, DiscoveryService } from "@nestjs/core";
import { GraphQLModule as BaseGraphQLModule } from "@nestjs/graphql";
import type { GraphQLObjectType, GraphQLSchema } from "graphql";

import { RETURN_TYPE_FOR_COMPLEXITY } from "./constants/field-complexity-defaults.constants.js";
import {
  MODULE_OPTIONS_TOKEN,
  RESERVE_EXPANDED_ARGS_COST,
} from "./graphql.constants.js";
import { GraphQLExceptionFilter } from "./graphql.exception-filter.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./graphql.module-definition.js";
import { GraphQLRootQueryFeature } from "./graphql-root-query-feature.js";
import type { ExpandedArgsCostInfo } from "./interfaces/expanded-args-cost-info.interface.js";
import type { GraphQLModuleOptions } from "./types/graphql-module-options.type.js";
import { applyDefaultFieldComplexity } from "./utils/apply-default-field-complexity.util.js";

const GRAPHQL_RUNTIME_MODE = Symbol("GraphQLRuntimeMode");

const graphqlOptionsModule = {
  module: class GraphQLRuntimeProbeModule {},
  imports: [ConfigModule],
  providers: [
    Logger,
    GraphQLExceptionFilter,
    {
      provide: GRAPHQL_RUNTIME_MODE,
      useFactory: () => true,
    },
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
      ],
      useFactory: (
        options: GraphQLModuleOptions | undefined,
        configService: ConfigService,
      ): GraphQLModuleOptions => ({
        path: "/graphql",
        useGlobalPrefix: true,
        sortSchema: true,
        graphiql: true,
        ...options,
        debug:
          options?.debug ??
          configService.get<string>("NODE_ENV") !== "production",
      }),
    },
  ],
  exports: [GRAPHQL_RUNTIME_MODE, MODULE_OPTIONS_TOKEN, GraphQLExceptionFilter],
};

/** Singleton core module hosting Apollo Server configuration and exception filter. */
@Module({
  imports: [
    graphqlOptionsModule,
    BaseGraphQLModule.forRootAsync({
      driver: ApolloDriver,
      imports: [graphqlOptionsModule, DiscoveryModule],
      inject: [
        MODULE_OPTIONS_TOKEN,
        GRAPHQL_RUNTIME_MODE,
        DiscoveryService,
        GraphQLExceptionFilter,
      ],
      useFactory: (
        options: GraphQLModuleOptions | null,
        isRuntimeMode: boolean | null,
        discovery: DiscoveryService,
        exceptionFilter: GraphQLExceptionFilter,
      ) => {
        const resolvedOptions = { ...options };
        delete resolvedOptions.debug;
        const features = isRuntimeMode
          ? discovery
              .getProviders()
              .filter((provider) => provider.token === GraphQLRootQueryFeature)
          : [];
        const { autoSchemaFile } = {
          autoSchemaFile: isRuntimeMode ? "schema.gql" : true,
          ...resolvedOptions,
        };
        const transformAutoSchemaFile =
          features.length > 0 || resolvedOptions.transformAutoSchemaFile;
        const schemaPath =
          typeof autoSchemaFile === "object"
            ? autoSchemaFile?.path
            : autoSchemaFile;
        const writesSchema =
          typeof schemaPath === "string" &&
          !!schemaPath &&
          !!transformAutoSchemaFile;
        // Nest writes the SDL first, then reuses its query type for the executable schema.
        const fileRoots = new WeakSet<GraphQLObjectType>();
        return {
          path: "/graphql",
          useGlobalPrefix: true,
          sortSchema: true,
          graphiql: true,
          ...resolvedOptions,
          autoSchemaFile,
          transformAutoSchemaFile,
          async transformSchema(schema: GraphQLSchema) {
            const root = schema.getQueryType();
            const fields = Object.values(root?.getFields() ?? {});
            const writingFile = writesSchema && !!root && !fileRoots.has(root);
            if (writingFile) {
              fileRoots.add(root);
            }
            for (const provider of features) {
              const feature = provider.instance as GraphQLRootQueryFeature;
              for (const field of fields) {
                const target = field.extensions[RETURN_TYPE_FOR_COMPLEXITY];
                if (typeof target === "function") {
                  feature.configure(field, target());
                }
              }
            }
            applyDefaultFieldComplexity(schema);
            const result =
              writingFile && !resolvedOptions.transformAutoSchemaFile
                ? schema
                : ((await resolvedOptions.transformSchema?.(schema)) ?? schema);
            if (writingFile) {
              return result;
            }
            for (const field of Object.values(
              result.getQueryType()?.getFields() ?? {},
            )) {
              const resolve = field.resolve;
              const transforms = features.flatMap((provider) => {
                const feature = provider.instance as GraphQLRootQueryFeature;
                const prepare = feature.prepareArgs?.(field);
                return prepare ? [prepare] : [];
              });
              if (!resolve || !transforms.length) {
                continue;
              }
              field.resolve = async (source, args, context, info) => {
                let expanded: Record<string, unknown> = args;
                try {
                  for (const prepare of transforms) {
                    expanded = await prepare(expanded, info);
                  }
                  if (expanded !== args) {
                    await (info as ExpandedArgsCostInfo)[
                      RESERVE_EXPANDED_ARGS_COST
                    ]?.(expanded);
                  }
                } catch (error) {
                  throw exceptionFilter.transform(error as Error);
                }
                return resolve(source, expanded, context, info);
              };
            }
            return result;
          },
        };
      },
    }),
  ],
  providers: [
    {
      provide: APP_FILTER,
      useExisting: GraphQLExceptionFilter,
    },
  ],
  exports: [graphqlOptionsModule],
})
export class GraphQLCoreModule {}
