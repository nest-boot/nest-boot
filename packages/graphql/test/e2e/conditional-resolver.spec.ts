import { Inject, Module, Scope } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { graphql } from "graphql";

import {
  createDynamicResolver,
  GraphQLModule,
  GraphQLSchemaHost,
  Query,
  Resolver,
} from "../../src/index.js";

it("isolates a conditional resolver across applications sharing a module", async () => {
  const enabledToken = Symbol("enabled");
  const constructed = vi.fn();
  @Resolver()
  class OptionalResolver {
    constructor() {
      constructed();
    }

    @Query(() => Boolean)
    optionalField() {
      return true;
    }
  }

  @Resolver()
  class RootResolver {
    constructor(
      @Inject(OptionalResolver)
      private readonly optionalResolver: OptionalResolver | null,
    ) {}
    @Query(() => Boolean)
    isEnabled() {
      return this.optionalResolver !== null;
    }
  }

  const optionalResolver = createDynamicResolver(OptionalResolver, {
    inject: [enabledToken],
    useFactory: (enabled: boolean) => ({ enabled }),
  });

  @Module({
    providers: [
      RootResolver,
      { provide: enabledToken, useValue: false },
      { provide: OptionalResolver, useClass: optionalResolver.resolver },
      optionalResolver.provider,
    ],
  })
  class FeatureModule {}

  const boot = async (enabled: boolean) => {
    const module = await Test.createTestingModule({
      imports: [FeatureModule, GraphQLModule.forRoot({ autoSchemaFile: true })],
      providers: [
        {
          provide: APP_GUARD,
          scope: Scope.REQUEST,
          useFactory: () => ({ canActivate: () => true }),
        },
      ],
    })
      .overrideProvider(enabledToken)
      .useValue(enabled)
      .compile();
    return module.createNestApplication();
  };
  const [on, off] = await Promise.all([boot(true), boot(false)]);
  try {
    await Promise.all([on.init(), off.init()]);
    expect(
      off.get(GraphQLSchemaHost).schema.getQueryType()?.getFields(),
    ).not.toHaveProperty("optionalField");
    expect(
      await graphql({
        schema: off.get(GraphQLSchemaHost).schema,
        contextValue: { req: {} },
        source: "{ isEnabled }",
      }),
    ).toEqual({ data: { isEnabled: false } });
    expect(constructed).not.toHaveBeenCalled();
    expect(
      await graphql({
        schema: on.get(GraphQLSchemaHost).schema,
        contextValue: { req: {} },
        source: "{ optionalField }",
      }),
    ).toEqual({ data: { optionalField: true } });
    expect(constructed).toHaveBeenCalledOnce();
  } finally {
    await Promise.all([on.close(), off.close()]);
  }
});
