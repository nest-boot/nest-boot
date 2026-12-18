// Adapted from nestjs/graphql's multiple-schema storage and resolveType tests.
import {
  Args,
  createUnionType,
  Field,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  Int,
  InterfaceType,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";
import { graphql, type GraphQLSchema, isObjectType } from "graphql";

@InterfaceType()
abstract class Resource {
  @Field(() => String)
  title!: string;
}

@ObjectType({ implements: [Resource] })
class Article extends Resource {}

@ObjectType()
class Draft extends Article {}

const SearchResult = createUnionType({
  name: "SearchResult",
  types: () => [Article, Draft] as const,
});

const Featured = createUnionType({
  name: "Featured",
  types: () => [Article, Draft] as const,
  resolveType: () => Promise.resolve(Article),
});

@Resolver(() => Article)
class EditorResolver {
  @Query(() => Featured)
  featured() {
    return { title: "featured" };
  }

  @Query(() => Resource)
  resource() {
    return new Draft();
  }

  @Query(() => SearchResult)
  search() {
    return new Draft();
  }

  @ResolveField(() => String)
  notes() {
    return "private";
  }

  @ResolveField(() => [String])
  tags(@Args("limit", { type: () => Int, nullable: true }) _limit?: number) {
    return [];
  }
}

@Resolver(() => Article)
class ReaderResolver {
  @Query(() => Article)
  article() {
    return new Article();
  }

  @ResolveField(() => [String])
  tags(@Args("limit", { type: () => Int }) _limit: number) {
    return [];
  }
}

let editor: GraphQLSchema;
let reader: GraphQLSchema;

beforeAll(async () => {
  const ref = await Test.createTestingModule({
    imports: [GraphQLSchemaBuilderModule],
  }).compile();
  try {
    const factory = ref.get(GraphQLSchemaFactory);
    editor = await factory.create([EditorResolver]);
    reader = await factory.create([ReaderResolver]);
  } finally {
    await ref.close();
  }
});

it("keeps field resolvers and argument nullability local to each schema", () => {
  const editorArticle = editor.getType("Article");
  const readerArticle = reader.getType("Article");
  assert(isObjectType(editorArticle) && isObjectType(readerArticle));
  expect(editorArticle.getFields().notes).toBeDefined();
  expect(readerArticle.getFields().notes).toBeUndefined();
  expect(reader.getType("Draft")).toBeUndefined();
  expect(String(editorArticle.getFields().tags.args[0].type)).toBe("Int");
  expect(String(readerArticle.getFields().tags.args[0].type)).toBe("Int!");
});

it("resolves interfaces and unions to the most derived class after another build", async () => {
  const result = await graphql({
    schema: editor,
    source:
      "{ resource { __typename } search { __typename } featured { __typename } }",
    rootValue: new EditorResolver(),
  });
  expect(result).toEqual({
    data: {
      resource: { __typename: "Draft" },
      featured: { __typename: "Article" },
      search: { __typename: "Draft" },
    },
  });
});

it.each(["resource", "search"])(
  "resolves %s from __typename and rejects unidentifiable results",
  async (field) => {
    const execute = (value: object) =>
      graphql({
        schema: editor,
        source: `{ ${field} { __typename } }`,
        rootValue: { [field]: value },
      });
    expect(await execute({ __typename: "Article" })).toEqual({
      data: { [field]: { __typename: "Article" } },
    });
    expect((await execute({})).errors?.[0].message).toMatch(
      /resolve|determine|instance/i,
    );
  },
);
