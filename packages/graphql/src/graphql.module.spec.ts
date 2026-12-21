import { ConfigService } from "@nest-boot/config";
import { Test } from "@nestjs/testing";
import { isEnumType } from "graphql";

import { GRAPHQL_MODULE_OPTIONS } from "./graphql.constants.js";
import {
  createDynamicEnumType,
  GraphQLModule,
  GraphQLSchemaHost,
  Query,
  Resolver,
} from "./index.js";

describe("GraphQLModule", () => {
  it.each([
    ["static import", GraphQLModule],
    ["forRoot()", GraphQLModule.forRoot()],
  ] as const)(
    "provides default Yoga options with %s",
    async (_, registration) => {
      const moduleRef = await Test.createTestingModule({
        imports: [registration],
      }).compile();

      try {
        expect(moduleRef.get(GRAPHQL_MODULE_OPTIONS)).toMatchObject({
          autoSchemaFile: "schema.gql",
          debug: !ConfigService.isProduction,
          graphiql: !ConfigService.isProduction,
          introspection: !ConfigService.isProduction,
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
    [true, undefined, false],
    [false, undefined, true],
    [false, false, false],
    [true, true, true],
  ] as const)(
    "keeps schema access independent of debug (production=%s, debug=%s)",
    async (isProduction, debug, expected) => {
      const moduleRef = await Test.createTestingModule({
        imports: [GraphQLModule.forRoot({ debug })],
      })
        .overrideProvider(ConfigService)
        .useValue({ isProduction })
        .compile();

      try {
        expect(moduleRef.get(GRAPHQL_MODULE_OPTIONS)).toMatchObject({
          debug: expected,
          graphiql: !isProduction,
          introspection: !isProduction,
        });
      } finally {
        await moduleRef.close();
      }
    },
  );

  it("keeps supported Yoga options for both registration methods", async () => {
    const options = {
      path: "/gql",
      graphiql: false,
      introspection: true,
      maxRecursiveSelections: false as const,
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
        expect(resolved).toMatchObject({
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
    const Status = createDynamicEnumType({
      name: "Status",
      description: "Preview status.",
    });
    @Resolver()
    class PreviewResolver {
      @Query(() => Status)
      status() {
        return "READY";
      }
    }

    const useFactory = vi.fn(() => ({ path: "/preview" }));
    const moduleRef = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRootAsync({ useFactory }),
        GraphQLModule.forFeature({
          enums: [{ type: Status, values: { READY: {} } }],
        }),
        GraphQLModule.forFeature({
          enums: [{ type: Status, values: { PENDING: {} } }],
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
