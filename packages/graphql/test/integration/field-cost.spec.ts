import {
  Extensions,
  Field,
  type GqlTypeReference,
  GraphQLModule,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  InterfaceType,
  IntersectionType,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";
import { isObjectType } from "graphql";

@ObjectType({ cost: 5, description: "Book", inheritDescription: true })
class PricedBook {
  @Field(() => String)
  title!: string;
}

@ObjectType({ cost: 8, inheritDescription: true })
class FeaturedBook extends PricedBook {
  @Field(() => String, { cost: 0 })
  label!: string;
}

@Resolver()
class PricedBookResolver {
  @Query(() => PricedBook)
  @Extensions({ catalog: "books", cost: 99 })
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

  @Query(() => PricedBook, { cost: 0 })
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
        @Field(() => PricedBook, { cost: first })
        book!: PricedBook;
      }

      @ObjectType()
      class B {
        @Extensions({ catalog: "books" })
        @Field(() => PricedBook, { cost: second })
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
        cost: expected,
      });
    },
  );

  it("ignores raw cost extensions on types and fields", async () => {
    @ObjectType()
    @Extensions({ cost: 99, catalog: "books" })
    class Book {
      @Field(() => String)
      @Extensions({ cost: 99, searchable: true })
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
    expect(book.extensions.cost).toBeUndefined();
    expect(book.getFields().title.extensions.searchable).toBe(true);
    expect(book.getFields().title.extensions.cost).toBeUndefined();
    expect(
      schema.getQueryType()?.getFields().book.extensions.cost,
    ).toBeUndefined();
  });

  it("inherits interface resolver pricing and overrides cost and list size independently", async () => {
    @InterfaceType()
    abstract class Catalog {
      @Field(() => [PricedBook])
      books!: PricedBook[];
    }

    @ObjectType({ implements: [Catalog] })
    class Shelf {
      @Field(() => [PricedBook])
      books!: PricedBook[];

      @Field(() => [PricedBook], { cost: 3, listSize: { assumedSize: 2 } })
      featured!: PricedBook[];

      @Field(() => [PricedBook], { cost: 6, listSize: { assumedSize: 8 } })
      recent!: PricedBook[];
    }

    @Resolver(() => Catalog)
    class CatalogResolver {
      @ResolveField(() => [PricedBook], {
        cost: 4,
        listSize: { assumedSize: 5 },
      })
      books() {
        return [];
      }
    }

    @Resolver(() => Shelf)
    class ShelfResolver {
      @Query(() => Shelf)
      shelf() {
        return new Shelf();
      }

      @ResolveField(() => [PricedBook], { cost: 7 })
      featured() {
        return [];
      }

      @ResolveField(() => [PricedBook], { listSize: { assumedSize: 1 } })
      recent() {
        return [];
      }
    }

    const schema = await factory.create([CatalogResolver, ShelfResolver]);
    const shelf = schema.getType("Shelf");
    assert(isObjectType(shelf));
    const { books, featured, recent } = shelf.getFields();
    expect(books.extensions).toMatchObject({
      cost: 4,
      listSize: { assumedSize: 5 },
    });
    expect(featured.extensions).toMatchObject({
      cost: 7,
      listSize: { assumedSize: 2 },
    });
    expect(recent.extensions).toMatchObject({
      cost: 6,
      listSize: { assumedSize: 1 },
    });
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
    expect(schema.getQueryType()?.getFields().edition.extensions.cost).toBe(8);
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
    expect(schema.getQueryType()?.getFields().edition.extensions.cost).toBe(5);
  });

  it("preserves field extensions when resolving an object type default", async () => {
    const schema = await factory.create([PricedBookResolver]);

    const fields = schema.getQueryType()?.getFields();
    assert.isDefined(fields);
    expect(fields.pricedBook.extensions).toEqual({
      catalog: "books",
      cost: 5,
    });
    expect(fields.featuredBook.extensions.cost).toBe(8);
    const featured = schema.getType("FeaturedBook");
    assert(isObjectType(featured));
    expect(featured.description).toBe("Book");
    expect(featured.getFields().label.extensions.cost).toBe(0);
    expect(fields.freeBook.extensions.cost).toBe(0);
    expect(fields.books.extensions.cost).toBeUndefined();
  });
});

it.each([
  [undefined, /Shelf.*sizedFields/],
  [[], /Shelf.*sizedFields/],
  [["missing"], /Shelf\.missing.*list field/],
  [["title"], /Shelf\.title.*list field/],
  [["books"], /Shelf\.books.*listSize/],
] as const)(
  "rejects invalid sizedFields at startup (%s)",
  async (sizedFields, error) => {
    @ObjectType()
    class Shelf {
      @Field(() => String)
      title!: string;

      @Field(() => [PricedBook], { listSize: { assumedSize: 2 } })
      books!: PricedBook[];
    }

    @Resolver()
    class ShelfResolver {
      // A dynamic reference defers list validation to the executable schema.
      @Query((): GqlTypeReference => Shelf, {
        listSize: { assumedSize: 3, sizedFields },
      })
      shelf() {
        return new Shelf();
      }
    }

    const module = await Test.createTestingModule({
      imports: [GraphQLModule.forRoot({ autoSchemaFile: true })],
      providers: [ShelfResolver],
    }).compile();
    try {
      await expect(module.init()).rejects.toThrow(error);
    } finally {
      await module.close();
    }
  },
);
