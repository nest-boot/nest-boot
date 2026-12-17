import {
  Args,
  createUnionType,
  Field,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  Int,
  ObjectType,
  Query,
  Resolver,
  Scalar,
} from "@nest-boot/graphql";
import { Test, type TestingModule } from "@nestjs/testing";
import { isScalarType, Kind, parseValue, type ValueNode } from "graphql";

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
    expect(type.parseValue("32")).toBe("id-32");
    expect(type.parseLiteral(parseValue('"32"'), {})).toBe("id-32");
    expect(type.serialize("id-32")).toBe("32");
  });
});
