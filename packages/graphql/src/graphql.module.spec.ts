import { Module } from "@nestjs/common";
import { GRAPHQL_MODULE_OPTIONS } from "@nestjs/graphql";
import { Test } from "@nestjs/testing";
import { buildSchema, type GraphQLSchema } from "graphql";

import { GRAPHQL_SCHEMA_TRANSFORM } from "./graphql.constants.js";
import { GraphQLModule } from "./graphql.module.js";
import type { GraphQLModuleOptions } from "./types/graphql-module-options.type.js";

describe("GraphQLModule", () => {
  it.each([
    ["static import", GraphQLModule],
    ["forRoot()", GraphQLModule.forRoot()],
  ] as const)(
    "provides default Apollo options with %s",
    async (_, registration) => {
      const moduleRef = await Test.createTestingModule({
        imports: [registration],
      }).compile();

      try {
        expect(moduleRef.get(GRAPHQL_MODULE_OPTIONS)).toMatchObject({
          autoSchemaFile: "schema.gql",
          graphiql: true,
          path: "/graphql",
          sortSchema: true,
          useGlobalPrefix: true,
        });
      } finally {
        await moduleRef.close();
      }
    },
  );

  it("passes the transformed schema to the application callback and respects the SDL opt-out", async () => {
    const original = buildSchema("type Query { first: String }");
    const transformed = buildSchema("type Query { second: String }");
    const feature = vi.fn((_schema: GraphQLSchema) =>
      Promise.resolve(transformed),
    );
    const application = vi.fn((schema: GraphQLSchema) => schema);
    @Module({
      providers: [{ provide: GRAPHQL_SCHEMA_TRANSFORM, useValue: feature }],
    })
    class FeatureModule {}
    const moduleRef = await Test.createTestingModule({
      imports: [
        FeatureModule,
        GraphQLModule.forRoot({
          transformSchema: application,
          transformAutoSchemaFile: false,
        }),
      ],
    }).compile();
    try {
      const options = moduleRef.get<GraphQLModuleOptions>(
        GRAPHQL_MODULE_OPTIONS,
      );
      expect(options.transformAutoSchemaFile).toBe(false);
      expect(await options.transformSchema?.(original)).toBe(transformed);
      expect(feature).toHaveBeenCalledWith(original);
      expect(application).toHaveBeenCalledWith(transformed);
    } finally {
      await moduleRef.close();
    }
  });

  it("merges custom options from forRoot and forRootAsync", async () => {
    for (const registration of [
      GraphQLModule.forRoot({ path: "/gql", graphiql: false }),
      GraphQLModule.forRootAsync({
        useFactory: () => ({ path: "/gql", graphiql: false }),
      }),
    ]) {
      const moduleRef = await Test.createTestingModule({
        imports: [registration],
      }).compile();

      try {
        expect(moduleRef.get(GRAPHQL_MODULE_OPTIONS)).toMatchObject({
          autoSchemaFile: "schema.gql",
          graphiql: false,
          path: "/gql",
          sortSchema: true,
        });
      } finally {
        await moduleRef.close();
      }
    }
  });
});
