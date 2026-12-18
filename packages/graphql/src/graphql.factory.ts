import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import { Injectable } from "@nestjs/common";
import { lexicographicSortSchema, printSchema } from "graphql";

import { GRAPHQL_SDL_FILE_HEADER } from "./graphql.constants.js";
import type { GraphQLModuleOptions } from "./interfaces/graphql-module-options.interface.js";
import { GraphQLSchemaFactory } from "./schema-builder/graphql-schema.factory.js";
import { TypeMetadataStorageHost } from "./schema-builder/storages/type-metadata.storage.js";
import { ResolversExplorerService } from "./services/resolvers-explorer.service.js";
import { ScalarsExplorerService } from "./services/scalars-explorer.service.js";
import { bindResolvers } from "./utils/bind-resolvers.util.js";

@Injectable()
export class GraphQLFactory {
  constructor(
    private readonly resolversExplorerService: ResolversExplorerService,
    private readonly scalarsExplorerService: ScalarsExplorerService,
    private readonly graphQLSchemaFactory: GraphQLSchemaFactory,
  ) {}

  generateSchema(options: GraphQLModuleOptions) {
    return TypeMetadataStorageHost.run(async () => {
      const handlers = this.resolversExplorerService.explore();
      const { scalarsMap = [] } = options.buildSchemaOptions ?? {};
      const buildOptions = {
        ...options.buildSchemaOptions,
        scalarsMap: [
          ...scalarsMap,
          ...this.scalarsExplorerService
            .getScalarsMap()
            .filter(
              ({ type }) => !scalarsMap.some((item) => item.type === type),
            ),
        ],
      };
      const schema = await this.graphQLSchemaFactory.create(
        this.resolversExplorerService.getAllCtors(),
        buildOptions,
      );
      bindResolvers(schema, handlers);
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
