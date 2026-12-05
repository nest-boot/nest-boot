import { LoggerModule } from "@nest-boot/logger";
import { Test } from "@nestjs/testing";

import { GraphQLLoggerModule } from "./graphql-logger.module.js";
import { GraphQLLoggerPlugin } from "./graphql-logger.plugin.js";

describe("GraphQLLoggerModule", () => {
  it.each([
    ["direct", () => GraphQLLoggerModule],
    ["forRoot", () => GraphQLLoggerModule.forRoot({})],
    [
      "forRootAsync",
      () => GraphQLLoggerModule.forRootAsync({ useFactory: () => ({}) }),
    ],
  ] as const)(
    "registers GraphQLLoggerPlugin via %s registration",
    async (_, register) => {
      const moduleRef = await Test.createTestingModule({
        imports: [LoggerModule.forRoot({ enabled: false }), register()],
      }).compile();

      try {
        expect(moduleRef.get(GraphQLLoggerPlugin)).toBeInstanceOf(
          GraphQLLoggerPlugin,
        );
      } finally {
        await moduleRef.close();
      }
    },
  );
});
