import {
  Extensions,
  Field,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";

@ObjectType()
class PricedBook {
  static readonly complexity = 5;

  @Field(() => String)
  title!: string;
}

@Resolver()
class PricedBookResolver {
  @Query(() => PricedBook)
  @Extensions({ catalog: "books" })
  pricedBook(): PricedBook {
    return { title: "Book" };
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
  it("preserves field extensions when resolving a static complexity default", async () => {
    const module = await Test.createTestingModule({
      imports: [GraphQLSchemaBuilderModule],
    }).compile();

    try {
      const schema = await module
        .get(GraphQLSchemaFactory)
        .create([PricedBookResolver]);

      const fields = schema.getQueryType()?.getFields();
      assert.isDefined(fields);
      expect(fields.pricedBook.extensions).toEqual({
        catalog: "books",
        complexity: 5,
      });
      expect(fields.freeBook.extensions.complexity).toBe(0);
      expect(fields.books.extensions.complexity).toBeUndefined();
    } finally {
      await module.close();
    }
  });
});
