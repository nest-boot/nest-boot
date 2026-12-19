import {
  Complexity,
  Extensions,
  Field,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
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

@Complexity(8)
@ObjectType()
class FeaturedBook extends PricedBook {
  @Complexity(0)
  @Field(() => String)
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
  it("preserves field extensions when resolving an object type default", async () => {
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
      expect(fields.featuredBook.extensions.complexity).toBe(8);
      const featured = schema.getType("FeaturedBook");
      assert(isObjectType(featured));
      expect(featured.getFields().label.extensions.complexity).toBe(0);
      expect(fields.freeBook.extensions.complexity).toBe(0);
      expect(fields.books.extensions.complexity).toBeUndefined();
    } finally {
      await module.close();
    }
  });
});
