// Adapted from nestjs/graphql's Observable and root-type-named field resolver tests.
import {
  CONTEXT,
  Context,
  Field,
  GraphQLModule,
  type GraphQLModuleOptions,
  GraphQLSchemaHost,
  ID,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import {
  Catch,
  Inject,
  NotFoundException,
  type Provider,
  Scope,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { ExternalContextCreator } from "@nestjs/core/helpers/external-context-creator.js";
import { Test } from "@nestjs/testing";
import { graphql, GraphQLError } from "graphql";
import { map, of, throwError } from "rxjs";

@ObjectType()
class Item {
  @Field(() => ID)
  id!: string;
}

@Resolver()
class ItemQuery {
  @Query(() => Item)
  item() {
    return { id: "1" };
  }
}

type Enhancers = GraphQLModuleOptions["fieldResolverEnhancers"];

const setup = async (
  providers: Provider[],
  fieldResolverEnhancers?: Enhancers,
) =>
  await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        debug: false,
        fieldResolverEnhancers,
      }),
    ],
    providers: [ItemQuery, ...providers],
  }).compile();

@Catch(NotFoundException)
class ItemFilter {
  catch() {
    return new GraphQLError("Handled", { extensions: { code: "HANDLED" } });
  }
}

@Resolver(() => Item)
class Fields {
  private readonly value = "plain";

  @ResolveField(() => String)
  plain() {
    return this.value;
  }

  @ResolveField(() => String)
  promised() {
    return Promise.resolve(this.value);
  }

  @ResolveField(() => String)
  stream() {
    return of("first", "last");
  }

  @ResolveField(() => String)
  decorated(@Context("label") label: string) {
    return of(label);
  }

  @ResolveField(() => String, { nullable: true })
  failing() {
    return throwError(() => new Error("private details"));
  }

  @UseGuards({ canActivate: () => false })
  @ResolveField(() => String, { nullable: true })
  guarded() {
    return this.value;
  }

  @UseInterceptors({
    intercept: (_, next) => next.handle().pipe(map(() => "intercepted")),
  })
  @ResolveField(() => String)
  intercepted() {
    return this.value;
  }

  @UseFilters(ItemFilter)
  @ResolveField(() => String, { nullable: true })
  missing(): string {
    throw new NotFoundException("Missing", { errorCode: "ITEM_MISSING" });
  }
}

it("skips Nest context creation only for plain singleton fields without parameter decorators", async () => {
  const module = await setup([Fields]);
  const create = vi.spyOn(module.get(ExternalContextCreator), "create");
  try {
    await module.init();
    expect(create.mock.calls.map((call) => call[2]).sort()).toEqual([
      "decorated",
      "item",
    ]);
    const result = await graphql({
      schema: module.get(GraphQLSchemaHost).schema,
      source:
        "{ item { plain promised stream decorated failing guarded intercepted missing } }",
      contextValue: { label: "context" },
    });
    expect(result.data).toEqual({
      item: {
        plain: "plain",
        promised: "plain",
        stream: "last",
        decorated: "context",
        failing: null,
        guarded: "plain",
        intercepted: "plain",
        missing: null,
      },
    });
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: ["item", "failing"],
          message: "Internal server error",
        }),
        expect.objectContaining({
          path: ["item", "missing"],
          extensions: { code: "ITEM_MISSING" },
        }),
      ]),
    );
  } finally {
    create.mockRestore();
    await module.close();
  }
});

it.each([
  {
    enhancer: "guards",
    guarded: null,
    intercepted: "plain",
    code: "ITEM_MISSING",
  },
  {
    enhancer: "interceptors",
    guarded: "plain",
    intercepted: "intercepted",
    code: "ITEM_MISSING",
  },
  {
    enhancer: "filters",
    guarded: "plain",
    intercepted: "plain",
    code: "HANDLED",
  },
] as const)(
  "runs just the selected $enhancer for nested fields",
  async ({ enhancer, guarded, intercepted, code }) => {
    const module = await setup([Fields], [enhancer]);
    try {
      await module.init();
      const result = await graphql({
        schema: module.get(GraphQLSchemaHost).schema,
        source: "{ item { guarded intercepted missing } }",
        contextValue: {},
      });
      expect(result.data).toEqual({
        item: { guarded, intercepted, missing: null },
      });
      expect(
        result.errors?.find((error) => error.path?.[1] === "missing")
          ?.extensions.code,
      ).toBe(code);
      if (guarded === null) {
        expect(
          result.errors?.find((error) => error.path?.[1] === "guarded")
            ?.extensions.code,
        ).toBe("FORBIDDEN");
      }
    } finally {
      await module.close();
    }
  },
);

@Resolver(() => Item)
class ScopedFields {
  constructor(@Inject("LABEL") private readonly label: string) {}

  @UseFilters(ItemFilter)
  @ResolveField(() => String, { nullable: true })
  labelValue() {
    return this.label;
  }
}

it.each([
  { enabled: false, code: "ITEM_MISSING" },
  { enabled: true, code: "HANDLED" },
])(
  "respects filters on request-scoped construction failures (enabled=$enabled)",
  async ({ enabled, code }) => {
    const module = await setup(
      [
        ScopedFields,
        {
          provide: "LABEL",
          scope: Scope.REQUEST,
          inject: [CONTEXT],
          useFactory: ({ label }: { label?: string }) => {
            if (!label) {
              throw new NotFoundException("Missing", {
                errorCode: "ITEM_MISSING",
              });
            }
            return label;
          },
        },
      ],
      enabled ? ["filters"] : [],
    );
    try {
      await module.init();
      const schema = module.get(GraphQLSchemaHost).schema;
      const run = (contextValue: object) =>
        graphql({ schema, source: "{ item { labelValue } }", contextValue });
      expect((await run({})).errors).toMatchObject([
        { path: ["item", "labelValue"], extensions: { code } },
      ]);
      expect(await run({ label: "next" })).toEqual({
        data: { item: { labelValue: "next" } },
      });
    } finally {
      await module.close();
    }
  },
);

it("checks class-based field filter registration only when enabled", async () => {
  const provider = { provide: Fields, useValue: new Fields() };
  const module = await setup([provider]);
  try {
    await module.init();
  } finally {
    await module.close();
  }
  const filtered = await setup([provider], ["filters"]);
  try {
    await expect(filtered.init()).rejects.toThrow(/Fields.missing.*ItemFilter/);
  } finally {
    await filtered.close();
  }
});

it("keeps guards enabled on an object type named like a root type", async () => {
  @ObjectType()
  class Subscription {
    @Field(() => String)
    secret!: string;
  }
  @Resolver(() => Subscription)
  class PlanResolver {
    @Query(() => Subscription)
    plan() {
      return {};
    }
    @UseGuards({ canActivate: () => false })
    @ResolveField(() => String, { nullable: true })
    secret() {
      return "private";
    }
  }
  const module = await setup([PlanResolver], []);
  try {
    await module.init();
    const result = await graphql({
      schema: module.get(GraphQLSchemaHost).schema,
      source: "{ plan { secret } }",
      contextValue: {},
    });
    expect(result.errors).toMatchObject([
      { extensions: { code: "FORBIDDEN" } },
    ]);
  } finally {
    await module.close();
  }
});
