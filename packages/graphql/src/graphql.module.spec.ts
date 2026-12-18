import { Test } from "@nestjs/testing";

import { GRAPHQL_MODULE_OPTIONS } from "#engine/graphql/index.js";

import { GraphQLModule, GraphQLSchemaHost, Query, Resolver } from "./index.js";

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
          maxRecursiveSelections: 10_000,
          path: "/graphql",
          useGlobalPrefix: true,
        });
      } finally {
        await moduleRef.close();
      }
    },
  );

  it("applies Apollo options for both registration methods", async () => {
    const options = {
      path: "/gql",
      graphiql: false,
      maxRecursiveSelections: false,
    };
    for (const registration of [
      GraphQLModule.forRoot(options),
      GraphQLModule.forRootAsync({
        useFactory: () => options,
      }),
    ]) {
      const moduleRef = await Test.createTestingModule({
        imports: [registration],
      }).compile();

      try {
        expect(moduleRef.get(GRAPHQL_MODULE_OPTIONS)).toMatchObject({
          autoSchemaFile: "schema.gql",
          graphiql: false,
          maxRecursiveSelections: false,
          path: "/gql",
        });
      } finally {
        await moduleRef.close();
      }
    }
  });

  it("builds an in-memory schema without resolving application options in preview mode", async () => {
    @Resolver()
    class PreviewResolver {
      @Query(() => Boolean)
      ready() {
        return true;
      }
    }

    const useFactory = vi.fn(() => ({ path: "/preview" }));
    const moduleRef = await Test.createTestingModule({
      imports: [GraphQLModule.forRootAsync({ useFactory })],
      providers: [PreviewResolver],
    }).compile({ preview: true });

    try {
      await moduleRef.init();
      expect(useFactory).not.toHaveBeenCalled();
      const schema = moduleRef.get(GraphQLSchemaHost).schema;
      expect(schema.getQueryType()?.getFields().ready).toBeDefined();
    } finally {
      await moduleRef.close();
    }
  });
});
