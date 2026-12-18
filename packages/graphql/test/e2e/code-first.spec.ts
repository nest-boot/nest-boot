// Adapted from the Apollo code-first default values, renamed args and interface resolver suites.
import {
  Args,
  Directive,
  Field,
  GraphQLModule,
  GraphQLSchemaHost,
  Info,
  InputType,
  Int,
  InterfaceType,
  ObjectType,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import { UseGuards } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import { graphql, type GraphQLResolveInfo, type GraphQLSchema } from "graphql";
import { of } from "rxjs";

@InputType()
class Filter {
  @Field(() => [String], { defaultValue: [] })
  tags!: string[];

  @Field(() => Int, { name: "max", defaultValue: 2 })
  limit!: number;
}

@Directive("@document")
@InterfaceType()
abstract class Document {
  @Field(() => String, { nullable: true })
  @Directive("@private")
  owner!: string | null;
}

@ObjectType({ implements: [Document] })
class Invoice extends Document {
  @Field(() => Int, { name: "value" })
  amount = 20;

  @Field(() => String)
  label() {
    return String(this.amount);
  }

  @Field(() => String, { name: "display" })
  formatted(
    args: object,
    context: { currency: string },
    info: GraphQLResolveInfo,
  ) {
    return [
      info.fieldName,
      context.currency,
      this.amount,
      Object.keys(args).length,
    ].join("/");
  }

  @Field(() => String, { defaultValue: "draft" })
  status!: string;
}

@Resolver(() => Document)
class DocumentResolver {
  @Query(() => Invoice)
  invoice() {
    return Object.assign(new Invoice(), { owner: "private" });
  }

  @ResolveField(() => String, { nullable: true })
  @Directive("@private")
  @UseGuards({ canActivate: () => false })
  owner() {
    return "private";
  }

  @Query(() => [Int])
  limits(@Args("filters", { type: () => [Filter] }) filters: Filter[]) {
    return filters.map((filter) => filter.limit);
  }

  @Query(() => String)
  summarize(
    @Args("filter", { type: () => Filter, defaultValue: {} }) filter: Filter,
  ) {
    filter.tags.push("temporary");
    return [filter.limit, filter.tags.length].join("/");
  }
}

@Resolver("Invoice")
class InvoiceResolver {
  @ResolveField(() => String)
  total(
    @Parent() invoice: { amount: number },
    @Info() info: GraphQLResolveInfo,
  ) {
    return of([info.fieldName, invoice.amount].join("/"));
  }
}

describe("Code-first execution", () => {
  let module: TestingModule;
  let schema: GraphQLSchema;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          fieldResolverEnhancers: ["guards"],
        }),
      ],
      providers: [DocumentResolver, InvoiceResolver],
    })
      .setLogger({ log: vi.fn(), warn: vi.fn(), error: vi.fn() })
      .compile();
    await module.init();
    schema = module.get(GraphQLSchemaHost).schema;
  });

  afterAll(async () => {
    await module.close();
  });

  it("completes omitted arguments and gives every operation fresh input defaults", async () => {
    for (const source of [
      "{ summarize }",
      "{ summarize(filter:{}) }",
      "{ summarize }",
    ]) {
      expect(await graphql({ schema, source })).toEqual({
        data: { summarize: "2/1" },
      });
    }
  });

  it("maps every list element before invoking a resolver", async () => {
    expect(
      await graphql({ schema, source: "{ limits(filters:[{max:0},{}]) }" }),
    ).toEqual({ data: { limits: [0, 2] } });
  });

  it("calls ordinary and renamed methods on their source and preserves field defaults", async () => {
    const result = await graphql({
      schema,
      source: "{ invoice { label value alias: display status } }",
      contextValue: { currency: "EUR" },
    });
    expect(result).toEqual({
      data: {
        invoice: {
          label: "20",
          value: 20,
          alias: "display/EUR/20/0",
          status: "draft",
        },
      },
    });
  });

  it("awaits observable fields on a named resolver", async () => {
    expect(
      await graphql({
        schema,
        source: "{ invoice { total } }",
        contextValue: {},
      }),
    ).toEqual({ data: { invoice: { total: "total/20" } } });
  });

  it("maps renamed input fields without replacing explicit zeroes", async () => {
    expect(
      await graphql({ schema, source: "{ summarize(filter:{max:0}) }" }),
    ).toEqual({ data: { summarize: "0/1" } });
  });

  it("enforces interface field guards on concrete objects even when they contain the value", async () => {
    const result = await graphql({
      schema,
      source: "{ invoice { owner } }",
      contextValue: {},
    });
    expect(result.data).toEqual({ invoice: { owner: null } });
    expect(result.errors).toMatchObject([
      { path: ["invoice", "owner"], extensions: { code: "FORBIDDEN" } },
    ]);
  });
});
