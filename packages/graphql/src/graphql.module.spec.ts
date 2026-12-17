import { Test } from "@nestjs/testing";

import { GRAPHQL_MODULE_OPTIONS } from "#engine/graphql/index.js";

import { GraphQLModule } from "./graphql.module.js";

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
          path: "/gql",
        });
      } finally {
        await moduleRef.close();
      }
    }
  });
});
