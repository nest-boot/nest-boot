import type { DynamicModule } from "@nestjs/common";

import { GraphQLConnectionModule } from "./graphql-connection.module.js";

describe("GraphQLConnectionModule", () => {
  it("registers module options with forRoot", () => {
    const module = GraphQLConnectionModule.forRoot({});
    const hostModule = module.imports?.[0] as DynamicModule;

    expect(module.module).toBe(GraphQLConnectionModule);
    expect(hostModule.providers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          useValue: {},
        }),
      ]),
    );
  });

  it("registers async options with forRootAsync", () => {
    const module = GraphQLConnectionModule.forRootAsync({
      useFactory: () => ({}),
    });
    const hostModule = module.imports?.[0] as DynamicModule;

    expect(module.module).toBe(GraphQLConnectionModule);
    expect(hostModule.imports).toEqual([]);
  });
});
