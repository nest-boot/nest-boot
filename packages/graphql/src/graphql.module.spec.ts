import { GRAPHQL_MODULE_OPTIONS } from "@nestjs/graphql";
import { Test } from "@nestjs/testing";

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
          sortSchema: true,
          useGlobalPrefix: true,
        });
      } finally {
        await moduleRef.close();
      }
    },
  );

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
