import {
  Args,
  ArgsType,
  createUnionType,
  Directive,
  Field,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  InputType,
  Int,
  InterfaceType,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
  Scalar,
} from "@nest-boot/graphql";
import { Test, type TestingModule } from "@nestjs/testing";
import {
  GraphQLScalarType,
  isScalarType,
  Kind,
  parseConstValue,
  type ValueNode,
} from "graphql";

class Unregistered {}

@ObjectType()
class Article {
  @Field(() => String)
  title!: string;
}

@ObjectType({ implements: () => [Unregistered] })
class InvalidArticle extends Article {}

const Search = createUnionType({
  name: "Search",
  types: () => [Article, Unregistered] as const,
});

describe("Code-first schema validation", () => {
  let module: TestingModule;
  let factory: GraphQLSchemaFactory;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [GraphQLSchemaBuilderModule],
    }).compile();
    factory = module.get(GraphQLSchemaFactory);
  });

  afterAll(async () => {
    await module.close();
  });

  it.each([
    [InvalidArticle, /Unregistered.*@InterfaceType/],
    [Search, /Search.*Unregistered.*@ObjectType/],
    [Unregistered, /Cannot determine a GraphQL output type.*result/],
  ] as const)("reports missing declarations for %s", async (type, error) => {
    @Resolver()
    class InvalidResolver {
      @Query(() => type)
      result() {
        return null;
      }
    }
    await expect(factory.create([InvalidResolver])).rejects.toThrow(error);
  });

  it("distinguishes output types used as input from missing types", async () => {
    @Resolver()
    class InvalidInputResolver {
      @Query(() => Article)
      article(@Args("input", { type: () => Article }) input: Article) {
        return input;
      }
    }
    await expect(factory.create([InvalidInputResolver])).rejects.toThrow(
      /Article.*@ObjectType.*@InputType/,
    );
  });

  it("rejects conflicting argument types on the same operation", async () => {
    @Resolver()
    class ConflictResolver {
      @Query(() => String)
      find(
        @Args("id", { type: () => Int }) id: number,
        @Args("id", { type: () => String }) name: string,
      ) {
        return [id, name].join("/");
      }
    }
    await expect(factory.create([ConflictResolver])).rejects.toThrow(
      /Argument "id".*ConflictResolver/,
    );
  });

  it.each([
    [undefined, /Undefined resolver type.*MissingHost/],
    ["Missing", /Cannot determine a GraphQL host type.*Missing.*title/],
  ] as const)(
    "reports invalid field resolver hosts (%s)",
    async (host, error) => {
      @(host ? Resolver(host) : Resolver())
      class MissingHost {
        @ResolveField(() => String)
        title() {
          return "title";
        }
      }
      await expect(factory.create([MissingHost])).rejects.toThrow(error);
    },
  );

  it("reports the method when an arguments class is missing its decorator", async () => {
    @Resolver()
    class InvalidArgs {
      @Query(() => String)
      search(@Args({ type: () => Unregistered }) _args: Unregistered) {
        return "result";
      }
    }
    await expect(factory.create([InvalidArgs])).rejects.toThrow(
      /Unregistered.*InvalidArgs#search/,
    );
  });

  it.each([
    ["first", /Argument "first".*passed to the resolver both/],
    ["limit", /named like.*limit.*SearchResolver/],
  ] as const)(
    "rejects a named argument colliding with an argument group via %s",
    async (name, error) => {
      @ArgsType()
      class Page {
        @Field(() => Int, { name: "first" }) limit!: number;
      }
      @Resolver()
      class SearchResolver {
        @Query(() => String)
        search(
          @Args({ type: () => Page }) _page: Page,
          @Args(name, { type: () => Int }) _count: number,
        ) {
          return "result";
        }
      }
      await expect(factory.create([SearchResolver])).rejects.toThrow(error);
    },
  );

  it("rejects a missing parent interface", async () => {
    @InterfaceType({ implements: [Unregistered] })
    abstract class Child {
      @Field(() => String)
      name!: string;
    }
    @Resolver()
    class ChildResolver {
      @Query(() => Child)
      child() {
        return null;
      }
    }
    await expect(factory.create([ChildResolver])).rejects.toThrow(
      /Unregistered.*@InterfaceType/,
    );
  });

  it("rejects a missing input declaration", async () => {
    @Resolver()
    class MissingInput {
      @Query(() => String)
      load(
        @Args("filter", { type: () => Unregistered }) _filter: Unregistered,
      ) {
        return "";
      }
    }
    await expect(factory.create([MissingInput])).rejects.toThrow(
      /Cannot determine.*input type.*Unregistered.*filter/,
    );
  });

  it("does not silently make a required argument optional with a null default", async () => {
    @Resolver()
    class InvalidDefault {
      @Query(() => String)
      load(
        @Args("filter", { type: () => String, defaultValue: null })
        filter: string,
      ) {
        return filter;
      }
    }
    await expect(factory.create([InvalidDefault])).rejects.toThrow(
      /filter.*defaultValue: null/,
    );
  });

  it("rejects invalid directive syntax at declaration time", () => {
    expect(() => Directive("@tag(")).toThrow(/directive/i);
  });

  it("reports invalid schema roots with the original errors", async () => {
    await expect(factory.create([])).rejects.toMatchObject({
      details: [
        expect.objectContaining({
          message: "Query root type must be provided.",
        }),
      ],
    });
  });

  it("rejects duplicate query names in strict mode", async () => {
    @Resolver()
    class Duplicate {
      @Query(() => String) title() {
        return "a";
      }
      @Query(() => String, { name: "title" }) other() {
        return "b";
      }
    }
    await expect(
      factory.create([Duplicate], { noDuplicatedFields: true }),
    ).rejects.toThrow(/multiple fields.*title.*Query/);
  });

  it("rejects conflicting property and decorator defaults", async () => {
    @InputType()
    class Defaults {
      @Field(() => Int, { defaultValue: 2 }) limit = 1;
    }
    @Resolver()
    class DefaultResolver {
      @Query(() => Int) total(
        @Args("options", { type: () => Defaults }) options: Defaults,
      ) {
        return options.limit;
      }
    }
    await expect(factory.create([DefaultResolver])).rejects.toThrow(
      /mis-matched default values.*limit.*Defaults/,
    );
  });

  it.each([
    [{ type: () => String, nullable: "items" as const }, /non-list type/],
    [
      { type: () => [String], nullable: "items" as const, defaultValue: [] },
      /Do not combine.*defaultValue/,
    ],
  ] as const)(
    "rejects invalid list argument settings %o",
    async (options, error) => {
      @Resolver()
      class ListResolver {
        @Query(() => String) names(@Args("tags", options) _tags: unknown) {
          return "ok";
        }
      }
      await expect(factory.create([ListResolver])).rejects.toThrow(error);
    },
  );

  it("rejects two types sharing a name when referenced by name", async () => {
    @ObjectType("Item")
    class One extends Article {}
    @ObjectType("Item")
    class Two extends Article {}
    @Resolver()
    class Ambiguous {
      @Query(() => One) one() {
        return new One();
      }
      @Query(() => Two) two() {
        return new Two();
      }
      @Query(() => "Item") item() {
        return null;
      }
    }
    await expect(factory.create([Ambiguous])).rejects.toThrow(
      /Item.*multiple types/,
    );
  });

  it("builds a custom scalar with its declared methods and metadata after failed builds", async () => {
    class Token {}

    @Scalar("Token", () => Token)
    class TokenScalar {
      description = "External token";
      prefix = "id-";
      parseValue(value: string) {
        return this.prefix + value;
      }
      parseLiteral(node: ValueNode) {
        return node.kind === Kind.STRING ? this.parseValue(node.value) : null;
      }
      serialize(value: string) {
        return value.slice(this.prefix.length);
      }
    }

    @Resolver()
    class TokenResolver {
      @Query(() => Token)
      token() {
        return "id-32";
      }
    }
    const schema = await factory.create([TokenResolver], [TokenScalar]);
    const type = schema.getType("Token");
    assert(isScalarType(type));
    expect(type.description).toBe("External token");
    expect(type.coerceInputValue("32")).toBe("id-32");
    expect(type.coerceInputLiteral?.(parseConstValue('"32"'))).toBe("id-32");
    expect(type.coerceOutputValue("id-32")).toBe("32");
  });

  it("keeps scalar registrations local when applications reuse schema options", async () => {
    @Scalar("Token")
    class TokenScalar {
      serialize(value: string) {
        return value;
      }
    }
    @Resolver()
    class StatusResolver {
      @Query(() => String)
      status() {
        return "ok";
      }
    }
    const other = await Test.createTestingModule({
      imports: [GraphQLSchemaBuilderModule],
    }).compile();
    const existing = new GraphQLScalarType({ name: "Existing" });
    const options = {
      scalarsMap: [{ type: class Existing {}, scalar: existing }],
    };
    try {
      const first = await factory.create(
        [StatusResolver],
        [TokenScalar],
        options,
      );
      const second = await other
        .get(GraphQLSchemaFactory)
        .create([StatusResolver], options);
      expect(first.getType("Token")).toBeDefined();
      expect(second.getType("Token")).toBeUndefined();
      expect(second.getType("Existing")).toBe(existing);
      expect(options.scalarsMap).toHaveLength(1);
      const rebuilt = await factory.create(
        [StatusResolver],
        [TokenScalar],
        options,
      );
      expect(rebuilt.getType("Token")).toBeDefined();
    } finally {
      await other.close();
    }
  });
});
