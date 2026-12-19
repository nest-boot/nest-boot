import {
  Extensions,
  Field,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  IntersectionType,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";
import { isObjectType } from "graphql";

@ObjectType({ complexity: 5 })
class PricedBook {
  @Field(() => String)
  title!: string;
}

@ObjectType({ complexity: 8 })
class FeaturedBook extends PricedBook {
  @Field(() => String, { complexity: 0 })
  label!: string;
}

@Resolver()
class PricedBookResolver {
  @Query(() => PricedBook)
  @Extensions({ catalog: "books" })
  pricedBook(): PricedBook {
    return { title: "Book" };
  }

  @Query(() => FeaturedBook, { nullable: true })
  featuredBook() {
    return null;
  }

  @Query(() => [PricedBook])
  books() {
    return [];
  }

  @Query(() => PricedBook, { complexity: 0 })
  freeBook() {
    return this.pricedBook();
  }
}

describe("GraphQLSchemaFactory.create", () => {
  let factory: GraphQLSchemaFactory;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [GraphQLSchemaBuilderModule],
    }).compile();
    factory = module.get(GraphQLSchemaFactory);
    return () => module.close();
  });

  it.each([
    [20, 0, 20],
    [0, 20, 0],
    [undefined, 20, 5],
  ] as const)(
    "keeps the first field cost in IntersectionType (%s, %s)",
    async (first, second, expected) => {
      @ObjectType()
      class A {
        @Field(() => PricedBook, { complexity: first })
        book!: PricedBook;
      }

      @ObjectType()
      class B {
        @Extensions({ catalog: "books" })
        @Field(() => PricedBook, { complexity: second })
        book!: PricedBook;
      }

      @ObjectType()
      class Shelf extends IntersectionType(A, B) {}

      @Resolver()
      class ShelfResolver {
        @Query(() => Shelf)
        shelf() {
          return new Shelf();
        }
      }

      const schema = await factory.create([ShelfResolver]);
      const shelf = schema.getType("Shelf");
      assert(isObjectType(shelf));
      expect(shelf.getFields().book.extensions).toEqual({
        catalog: "books",
        complexity: expected,
      });
    },
  );

  it("preserves field extensions when resolving an object type default", async () => {
    const schema = await factory.create([PricedBookResolver]);

    const fields = schema.getQueryType()?.getFields();
    assert.isDefined(fields);
    expect(fields.pricedBook.extensions).toEqual({
      catalog: "books",
      complexity: 5,
    });
    expect(fields.featuredBook.extensions.complexity).toBe(8);
    const featured = schema.getType("FeaturedBook");
    assert(isObjectType(featured));
    expect(featured.getFields().label.extensions.complexity).toBe(0);
    expect(fields.freeBook.extensions.complexity).toBe(0);
    expect(fields.books.extensions.complexity).toBeUndefined();
  });
});
