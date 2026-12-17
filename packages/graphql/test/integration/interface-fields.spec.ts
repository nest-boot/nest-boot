import {
  Directive,
  Extensions,
  Field,
  GraphQLModule,
  GraphQLSchemaHost,
  InterfaceType,
  ObjectType,
  Query,
  Resolver,
  UseFieldMiddleware,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";
import { graphql, isObjectType } from "graphql";

@InterfaceType()
@Extensions({ scope: "internal", policy: "default" })
@Directive("@resource")
abstract class Document {
  @Field(() => String)
  author!: string;
}

@InterfaceType({ implements: () => [Document] })
@Extensions({ policy: "admin" })
@Directive("@resource")
abstract class Restricted extends Document {
  @Extensions({ role: "admin" })
  @UseFieldMiddleware(() => "masked")
  @Field(() => String, { description: "Restricted author" })
  declare author: string;
}

@ObjectType({ implements: [Document, Restricted] })
class Invoice {}

@ObjectType({ implements: [Restricted, Document] })
class Receipt {}

@Resolver()
class DocumentsResolver {
  @Query(() => [Restricted])
  documents() {
    return [new Invoice(), new Receipt()].map((item) =>
      Object.assign(item, { author: "private" }),
    );
  }
}

it("uses the stricter interface field and middleware in either declaration order", async () => {
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      GraphQLModule.forFeature({ types: [Invoice, Receipt] }),
    ],
    providers: [DocumentsResolver],
  }).compile();
  try {
    await module.init();
    const schema = module.get(GraphQLSchemaHost).schema;
    const restricted = schema.getType("Restricted");
    expect(restricted?.extensions).toMatchObject({
      scope: "internal",
      policy: "admin",
    });
    expect(restricted?.astNode?.directives?.map((d) => d.name.value)).toEqual([
      "resource",
    ]);
    for (const name of ["Invoice", "Receipt"]) {
      const type = schema.getType(name);
      assert(isObjectType(type));
      expect(type.getFields().author).toMatchObject({
        description: "Restricted author",
        extensions: { role: "admin" },
      });
    }
    const result = await graphql({
      schema,
      source: "{ documents { __typename author } }",
    });
    expect(result).toEqual({
      data: {
        documents: [
          { __typename: "Invoice", author: "masked" },
          { __typename: "Receipt", author: "masked" },
        ],
      },
    });
  } finally {
    await module.close();
  }
});
