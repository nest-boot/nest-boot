// Adapted from the Apollo code-first default values, renamed args and interface resolver suites.
import {
  Args,
  Field,
  GraphQLModule,
  GraphQLSchemaHost,
  InputType,
  Int,
  InterfaceType,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import { UseGuards } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import { graphql, type GraphQLSchema } from "graphql";

@InputType()
class Filter {
  @Field(() => [String], { defaultValue: [] })
  tags!: string[];

  @Field(() => Int, { name: "max", defaultValue: 2 })
  limit!: number;
}

@InterfaceType()
abstract class Document {
  @Field(() => String, { nullable: true })
  owner!: string | null;
}

@ObjectType({ implements: [Document] })
class Invoice extends Document {}

@Resolver(() => Document)
class DocumentResolver {
  @Query(() => Invoice)
  invoice() {
    return { owner: "private" };
  }

  @ResolveField(() => String, { nullable: true })
  @UseGuards({ canActivate: () => false })
  owner() {
    return "private";
  }

  @Query(() => String)
  summarize(
    @Args("filter", { type: () => Filter, defaultValue: {} }) filter: Filter,
  ) {
    filter.tags.push("temporary");
    return [filter.limit, filter.tags.length].join("/");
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
          fieldResolverEnhancers: ["guards", "filters"],
        }),
      ],
      providers: [DocumentResolver],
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
