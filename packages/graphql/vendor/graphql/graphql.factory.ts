import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { Injectable } from "@nestjs/common";
import { lexicographicSortSchema, printSchema } from "graphql";
import { GRAPHQL_SDL_FILE_HEADER } from "./graphql.constants.js";
import type { GraphQLModuleOptions } from "./interfaces/index.js";
import { GraphQLSchemaFactory } from "./schema-builder/graphql-schema.factory.js";
import { withSchemaMetadata } from "./schema-builder/storages/type-metadata.storage.js";
import {
  ResolversExplorerService,
  ScalarsExplorerService,
} from "./services/index.js";
import { bindResolvers } from "./utils/resolver-binding.util.js";

@Injectable()
export class GraphQLFactory {
  constructor(
    private readonly resolvers: ResolversExplorerService,
    private readonly scalars: ScalarsExplorerService,
    private readonly schemaFactory: GraphQLSchemaFactory,
  ) {}

  generateSchema(options: GraphQLModuleOptions) {
    return withSchemaMetadata(async () => {
      const handlers = this.resolvers.explore();
      const { scalarsMap = [], fieldMiddleware = [] } =
        options.buildSchemaOptions ?? {};
      const buildOptions = {
        ...options.buildSchemaOptions,
        includeModules: options.include,
        scalarsMap: [
          ...scalarsMap,
          ...this.scalars
            .getScalarsMap()
            .filter(
              ({ type }) => !scalarsMap.some((item) => item.type === type),
            ),
        ],
      };
      const schema = await this.schemaFactory.create(
        this.resolvers.getAllCtors(),
        buildOptions,
      );
      bindResolvers(schema, handlers, fieldMiddleware);
      const transformed = (await options.transformSchema?.(schema)) ?? schema;
      const sorted = lexicographicSortSchema(transformed);
      if (typeof options.autoSchemaFile === "string") {
        const newline = buildOptions.addNewlineAtEnd ? "\n" : "";
        await mkdir(dirname(options.autoSchemaFile), { recursive: true });
        await writeFile(
          options.autoSchemaFile,
          GRAPHQL_SDL_FILE_HEADER + printSchema(sorted) + newline,
        );
      }
      return sorted;
    });
  }
}
