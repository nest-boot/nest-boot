import {
  Extensions,
  Field,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  IntersectionType,
  Mutation,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";
import { isObjectType } from "graphql";

@ObjectType({ complexity: 5, description: "Book", inheritDescription: true })
class PricedBook {
  @Field(() => String)
  title!: string;
}

@ObjectType({ complexity: 8, inheritDescription: true })
class FeaturedBook extends PricedBook {
  @Field(() => String, { complexity: 0 })
  label!: string;
}

@Resolver()
class PricedBookResolver {
  @Query(() => PricedBook)
  @Extensions({ catalog: "books", complexity: 99 })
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

  it("keeps mutation base costs independent of extension order", async () => {
    @Resolver()
    class BookMutations {
      @Extensions({ mutationComplexity: 0, catalog: "books" })
      @Mutation(() => Boolean, { mutationComplexity: 8 })
      publish() {
        return true;
      }

      @Mutation(() => Boolean, { mutationComplexity: 8 })
      @Extensions({ mutationComplexity: 0, catalog: "books" })
      unpublish() {
        return true;
      }

      @Extensions({ mutationComplexity: 0 })
      @Mutation(() => Boolean)
      archive() {
        return true;
      }
    }

    const schema = await factory.create([PricedBookResolver, BookMutations]);
    const fields = schema.getMutationType()?.getFields();
    assert.isDefined(fields);
    for (const field of [fields.publish, fields.unpublish]) {
      expect(field.extensions).toMatchObject({
        mutationComplexity: 8,
        catalog: "books",
      });
    }
    expect(fields.archive.extensions.mutationComplexity).toBeUndefined();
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

  it("ignores raw complexity extensions on types and fields", async () => {
    @ObjectType()
    @Extensions({ complexity: 99, catalog: "books" })
    class Book {
      @Field(() => String)
      @Extensions({ complexity: 99, searchable: true })
      title!: string;
    }

    @Resolver()
    class BookResolver {
      @Query(() => Book)
      book() {
        return new Book();
      }
    }

    const schema = await factory.create([BookResolver]);
    const book = schema.getType("Book");
    assert(isObjectType(book));
    expect(book.extensions.catalog).toBe("books");
    expect(book.extensions.complexity).toBeUndefined();
    expect(book.getFields().title.extensions.searchable).toBe(true);
    expect(book.getFields().title.extensions.complexity).toBeUndefined();
    expect(
      schema.getQueryType()?.getFields().book.extensions.complexity,
    ).toBeUndefined();
  });

  it("inherits the nearest object cost across an undecorated base class", async () => {
    class Intermediate extends FeaturedBook {}
    @ObjectType()
    class Edition extends Intermediate {
      @Field(() => String)
      isbn!: string;
    }

    @Resolver()
    class EditionResolver {
      @Query(() => Edition)
      edition() {
        return new Edition();
      }
    }

    const schema = await factory.create([EditionResolver]);
    expect(
      schema.getQueryType()?.getFields().edition.extensions.complexity,
    ).toBe(8);
    expect(schema.getType("Edition")?.description).toBeUndefined();
  });

  it("inherits the cost when the subclass is declared during schema construction", async () => {
    let edition: typeof PricedBook | undefined;
    @Resolver()
    class EditionResolver {
      @Query(() => {
        if (!edition) {
          @ObjectType()
          class Edition extends PricedBook {}
          edition = Edition;
        }
        return edition;
      })
      edition() {
        return new PricedBook();
      }
    }

    const schema = await factory.create([EditionResolver]);
    expect(
      schema.getQueryType()?.getFields().edition.extensions.complexity,
    ).toBe(5);
  });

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
    expect(featured.description).toBe("Book");
    expect(featured.getFields().label.extensions.complexity).toBe(0);
    expect(fields.freeBook.extensions.complexity).toBe(0);
    expect(fields.books.extensions.complexity).toBeUndefined();
  });
});
