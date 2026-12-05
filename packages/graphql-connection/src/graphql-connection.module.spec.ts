import { EntityManager, MikroORM } from "@mikro-orm/core";
import { Test } from "@nestjs/testing";

import { ConnectionManager } from "./connection.manager.js";
import { GraphQLConnectionModule } from "./graphql-connection.module.js";

describe("GraphQLConnectionModule", () => {
  it.each([
    ["direct", () => GraphQLConnectionModule],
    ["forRoot", () => GraphQLConnectionModule.forRoot({})],
    [
      "forRootAsync",
      () => GraphQLConnectionModule.forRootAsync({ useFactory: () => ({}) }),
    ],
  ] as const)(
    "provides ConnectionManager via %s registration",
    async (_, register) => {
      const moduleRef = await Test.createTestingModule({
        imports: [register()],
      })
        .overrideProvider(MikroORM)
        .useValue({ em: { getConnection: () => ({}) }, close: vi.fn() })
        .overrideProvider(EntityManager)
        .useValue({})
        .compile();

      try {
        expect(moduleRef.get(ConnectionManager)).toBeInstanceOf(
          ConnectionManager,
        );
      } finally {
        await moduleRef.close();
      }
    },
  );
});
