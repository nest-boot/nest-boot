import { Inject, UseGuards } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { graphql } from "graphql/index.js";

import {
  Args,
  ArgsType,
  Context,
  Field,
  GraphQLModule,
  GraphQLSchemaHost,
  HideField,
  ObjectType,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "../../src/index.js";

it("binds inherited field resolvers while keeping hidden fields private", async () => {
  @ObjectType({ isAbstract: true })
  class Account {
    @Field(() => String)
    label!: string;

    @HideField()
    token!: string;
  }

  @ObjectType()
  class Member extends Account {}

  class LabelFormatter {
    format(label: string) {
      return label.toUpperCase();
    }
  }

  @Resolver(() => Account)
  class AccountResolver {
    constructor(
      @Inject(LabelFormatter) private readonly labelFormatter: LabelFormatter,
    ) {}

    @Query(() => Member)
    member() {
      return { label: "stored", token: "internal" };
    }

    @ResolveField(() => String)
    label(@Parent() account: Account) {
      return this.labelFormatter.format(account.label);
    }
  }

  const module = await Test.createTestingModule({
    imports: [GraphQLModule.forRoot({ autoSchemaFile: true })],
    providers: [AccountResolver, LabelFormatter],
  }).compile();
  try {
    await module.init();
    const schema = module.get(GraphQLSchemaHost).schema;
    const result = await graphql({ schema, source: "{ member { label } }" });
    expect(result).toEqual({ data: { member: { label: "STORED" } } });
    expect(
      (await graphql({ schema, source: "{ member { token } }" })).errors?.[0]
        ?.message,
    ).toContain('Cannot query field "token"');
  } finally {
    await module.close();
  }
});

@Resolver()
class BaseResolver {
  @Query(() => String)
  record() {
    return "private";
  }
}

@Resolver()
class SecuredResolver extends BaseResolver {
  @UseGuards({ canActivate: () => false })
  @Query(() => String, { description: "Requires login" })
  override record() {
    return super.record();
  }
}

it.each([
  [BaseResolver, SecuredResolver],
  [SecuredResolver, BaseResolver],
])(
  "applies the guarded override when %s is registered first",
  async (first, second) => {
    const module = await Test.createTestingModule({
      imports: [GraphQLModule.forRoot({ autoSchemaFile: true })],
      providers: [first, second],
    })
      .setLogger({ log: vi.fn(), error: vi.fn(), warn: vi.fn() })
      .compile();
    try {
      await module.init();
      const schema = module.get(GraphQLSchemaHost).schema;
      expect(schema.getQueryType()?.getFields().record.description).toBe(
        "Requires login",
      );
      const result = await graphql({
        schema,
        source: "{ record }",
        contextValue: {},
      });
      expect(result.data).toBeNull();
      expect(result.errors).toMatchObject([
        { extensions: { code: "FORBIDDEN" } },
      ]);
    } finally {
      await module.close();
    }
  },
);

it("keeps inherited argument pipes unless an override rebinds the parameter", async () => {
  @ArgsType()
  class SearchArgs {
    @Field(() => String, { name: "text" }) term!: string;
  }
  const trim = {
    transform: (args: SearchArgs) => ({ ...args, term: args.term.trim() }),
  };
  const upper = {
    transform: (args: SearchArgs) => ({
      ...args,
      term: args.term.toUpperCase(),
    }),
  };
  @Resolver({ isAbstract: true })
  abstract class BaseSearch {
    @Query(() => String)
    @Reflect.metadata("design:paramtypes", [SearchArgs, String])
    search(
      @Args(trim, upper) args: SearchArgs,
      @Args("suffix", { transform: (value: string) => value.trim() })
      suffix: string,
    ) {
      return args.term + suffix;
    }
  }
  @Resolver()
  class Search extends BaseSearch {
    @Query(() => String)
    override search(args: SearchArgs, @Context("suffix") suffix: string) {
      return super.search(args, suffix);
    }
  }
  const module = await Test.createTestingModule({
    imports: [GraphQLModule.forRoot({ autoSchemaFile: true })],
    providers: [Search],
  }).compile();
  try {
    await module.init();
    const schema = module.get(GraphQLSchemaHost).schema;
    expect(
      schema
        .getQueryType()
        ?.getFields()
        .search.args.map((arg) => arg.name),
    ).toEqual(["text"]);
    expect(
      await graphql({
        schema,
        source: '{search(text:" hello ")}',
        contextValue: { suffix: "!" },
      }),
    ).toEqual({ data: { search: "HELLO!" } });
  } finally {
    await module.close();
  }
});
