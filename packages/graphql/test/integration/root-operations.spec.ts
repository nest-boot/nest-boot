import {
  Field,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  Mutation,
  ObjectType,
  Query,
  Resolver,
  Subscription,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";
import { getNamedType, isObjectType } from "graphql";

@ObjectType()
class EditPayload {
  @Field(() => "Query")
  query!: object;
}

@Resolver()
class Books {
  @Query(() => [String], { name: "books", complexity: 0 })
  list() {
    return [];
  }

  @Mutation(() => EditPayload, { name: "edit", mutationComplexity: 7 })
  update() {
    return { query: {} };
  }

  @Subscription(() => String, { name: "edited", complexity: 3 })
  async *changes() {
    yield { edited: "book" };
  }
}

it("keeps operation metadata on the correct root and links a mutation payload to Query", async () => {
  const module = await Test.createTestingModule({
    imports: [GraphQLSchemaBuilderModule],
  }).compile();
  try {
    const schema = await module.get(GraphQLSchemaFactory).create([Books]);
    const query = schema.getQueryType();
    const edit = schema.getMutationType()?.getFields().edit;
    const edited = schema.getSubscriptionType()?.getFields().edited;
    expect(query?.getFields().books.extensions.complexity).toBe(0);
    expect(edit?.extensions.mutationComplexity).toBe(7);
    expect(edited?.extensions.complexity).toBe(3);
    const payload = getNamedType(edit?.type);
    assert(isObjectType(payload));
    expect(getNamedType(payload.getFields().query.type)).toBe(query);
  } finally {
    await module.close();
  }
});
