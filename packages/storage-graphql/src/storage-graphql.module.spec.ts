vi.mock("@nest-boot/graphql", () => {
  const decorator = () => () => undefined;
  return {
    Args: decorator,
    createDynamicResolver: (resolver: unknown) => ({
      resolver,
      provider: { provide: Symbol("DYNAMIC_RESOLVER"), useValue: resolver },
    }),
    Field: decorator,
    InputType: decorator,
    Int: Number,
    Mutation: decorator,
    ObjectType: decorator,
    Resolver: decorator,
  };
});

import { StorageModule } from "@nest-boot/storage";
import { MODULE_METADATA } from "@nestjs/common/constants.js";

import { StorageGraphQLModule } from "./storage-graphql.module.js";
import { StorageGraphQLCoreModule } from "./storage-graphql-core.module.js";

describe("StorageGraphQLModule", () => {
  it("delegates to StorageGraphQLCoreModule which strongly imports StorageModule", () => {
    expect(
      Reflect.getMetadata(MODULE_METADATA.IMPORTS, StorageGraphQLModule),
    ).toEqual([StorageGraphQLCoreModule]);
    expect(
      Reflect.getMetadata(MODULE_METADATA.IMPORTS, StorageGraphQLCoreModule),
    ).toEqual([StorageModule]);
  });

  it("exposes forRoot and forRootAsync static registration methods preserving module identity", () => {
    expect(StorageGraphQLModule.forRoot({}).module).toBe(StorageGraphQLModule);
    expect(
      StorageGraphQLModule.forRootAsync({ useFactory: () => ({}) }).module,
    ).toBe(StorageGraphQLModule);
  });
});
