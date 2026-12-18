import { ConfigService } from "@nest-boot/config";
import { Test } from "@nestjs/testing";
import { isEnumType } from "graphql";

import { GRAPHQL_MODULE_OPTIONS } from "./graphql.constants.js";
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
          debug: ConfigService.isDebug,
          graphiql: ConfigService.isDebug,
          introspection: ConfigService.isDebug,
          maxRecursiveSelections: 10_000,
          path: "/graphql",
          useGlobalPrefix: true,
        });
      } finally {
        await moduleRef.close();
      }
    },
  );

  it.each([
    [false, undefined, false],
    [true, undefined, true],
    [true, false, false],
    [false, true, true],
  ] as const)(
    "defaults the editor and introspection to ConfigService.isDebug=%s while debug=%s resolves to %s",
    async (defaultDebug, debug, expected) => {
      const moduleRef = await Test.createTestingModule({
        imports: [GraphQLModule.forRoot({ debug })],
      })
        .overrideProvider(ConfigService)
        .useValue({ isDebug: defaultDebug })
        .compile();

      try {
        expect(moduleRef.get(GRAPHQL_MODULE_OPTIONS)).toMatchObject({
          debug: expected,
          graphiql: defaultDebug,
          introspection: defaultDebug,
        });
      } finally {
        await moduleRef.close();
      }
    },
  );

  it("keeps supported Apollo options for both registration methods", async () => {
    const untyped: Record<string, unknown> = {
      typeDefs: "type Query { stale: String }",
    };
    const options = {
      ...untyped,
      executionOptions: { maxCoercionErrors: 2 },
      path: "/gql",
      graphiql: false,
      introspection: true,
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
        const resolved = moduleRef.get(GRAPHQL_MODULE_OPTIONS);
        expect(resolved).not.toHaveProperty("typeDefs");
        expect(resolved).toMatchObject({
          executionOptions: { maxCoercionErrors: 2 },
          autoSchemaFile: "schema.gql",
          graphiql: false,
          introspection: true,
          maxRecursiveSelections: false,
          path: "/gql",
        });
      } finally {
        await moduleRef.close();
      }
    }
  });

  it("builds an in-memory schema without resolving application options in preview mode", async () => {
    const status = { type: Object.freeze({}), name: "Status" };
    @Resolver()
    class PreviewResolver {
      @Query(() => status.type)
      status() {
        return "READY";
      }
    }

    const useFactory = vi.fn(() => ({ path: "/preview" }));
    const moduleRef = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRootAsync({ useFactory }),
        GraphQLModule.forFeature({
          enums: [{ ...status, values: { READY: {} } }],
        }),
        GraphQLModule.forFeature({
          enums: [{ ...status, values: { PENDING: {} } }],
        }),
      ],
      providers: [PreviewResolver],
    }).compile({ preview: true });

    try {
      await moduleRef.init();
      expect(useFactory).not.toHaveBeenCalled();
      const schema = moduleRef.get(GraphQLSchemaHost).schema;
      const type = schema.getType("Status");
      assert(isEnumType(type));
      expect(type.getValues().map(({ name }) => name)).toEqual([
        "PENDING",
        "READY",
      ]);
    } finally {
      await moduleRef.close();
    }
  });
});
