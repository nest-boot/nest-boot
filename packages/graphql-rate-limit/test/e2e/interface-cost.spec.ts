import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  Extensions,
  Field,
  GraphQLModule,
  GraphQLSchemaHost,
  GraphQLSchemaTransformer,
  Int,
  InterfaceType,
  ObjectType,
  Query,
  Resolver,
  withFieldArgsTransform,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";
import type { GraphQLSchema } from "graphql";
import request from "supertest";

import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";

@Extensions({ cost: 4 })
@InterfaceType()
abstract class Document {
  @Field(() => String)
  title!: string;

  @Field(() => String)
  description!: string;

  @Field(() => Int)
  pages!: number;
}

@ObjectType({ implements: [Document] })
class Invoice {
  @Field(() => String, { cost: 20 })
  title = "Invoice";

  @Field(() => String, { cost: 5 })
  description = "Details";
}

@ObjectType({ implements: [Document] })
class Receipt {
  @Field(() => String, { cost: 5 })
  title = "Receipt";

  @Field(() => String, { cost: 20 })
  description = "Details";
}

const read = vi.fn(() => Object.assign(new Receipt(), { pages: 3 }));

@Resolver()
class DocumentResolver {
  @Query(() => [Document], { listSize: { assumedSize: 1 } })
  documents() {
    return [read()];
  }

  @Query(() => Document)
  document() {
    return read();
  }
}

const load = vi.fn(async (type: string) => ({
  pages: type === "Invoice" ? 15 : 3,
}));

class DocumentTransformer extends GraphQLSchemaTransformer {
  transform(schema: GraphQLSchema) {
    return mapSchema(schema, {
      [MapperKind.OBJECT_FIELD]: (field, name, type) =>
        name === "pages"
          ? withFieldArgsTransform(
              {
                ...field,
                extensions: {
                  ...field.extensions,
                  cost: (args: { pages?: number }) => args.pages ?? 1,
                },
              },
              () => load(type),
            )
          : undefined,
    });
  }
}

it("reserves the largest complete implementation and settles the returned object", async () => {
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      GraphQLModule.forFeature({ types: [Invoice, Receipt] }),
      GraphQLRateLimitModule.forRoot({ maxCost: 26 }),
    ],
    providers: [DocumentResolver, DocumentTransformer],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    const run = (selection: string) =>
      request(app.getHttpServer())
        .post("/graphql")
        .send({ query: `{ document { ${selection} } }` });
    const both = await run("title description ... on Invoice { title }").expect(
      200,
    );
    expect(both.body).toMatchObject({
      data: { document: { title: "Receipt", description: "Details" } },
      extensions: { cost: { requestedQueryCost: 26, actualQueryCost: 26 } },
    });
    const schema = app.get(GraphQLSchemaHost).schema;
    expect(schema.getType("Document")?.extensions.cost).toBe(4);
    const list = await request(app.getHttpServer())
      .post("/graphql")
      .send({ query: "{ documents { title } }" })
      .expect(200);
    expect(list.body).toMatchObject({
      data: { documents: [{ title: "Receipt" }] },
      extensions: { cost: { requestedQueryCost: 21, actualQueryCost: 6 } },
    });
    const single = await run("title").expect(200);
    expect(single.body).toMatchObject({
      extensions: { cost: { requestedQueryCost: 21, actualQueryCost: 6 } },
    });
    expect(load).not.toHaveBeenCalled();

    const prepared = await run("pages").expect(200);
    expect(prepared.body).toMatchObject({
      extensions: { cost: { requestedQueryCost: 16, actualQueryCost: 4 } },
    });
    expect(load).toHaveBeenCalledTimes(2);

    read.mockClear();
    await run("title duplicate: title").expect(429);
    await run("title pages").expect(429);
    expect(read).not.toHaveBeenCalled();
    expect(load).toHaveBeenCalledTimes(4);
  } finally {
    await app.close();
  }
});
