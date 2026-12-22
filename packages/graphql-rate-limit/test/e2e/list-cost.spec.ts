import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  Field,
  GraphQLModule,
  Int,
  ObjectType,
  Query,
  Resolver,
  withFieldArgsTransform,
} from "@nest-boot/graphql";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import * as fc from "fast-check";
import request from "supertest";

import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";

@ObjectType({ cost: 1 })
class Row {
  @Field(() => Int, { cost: 2 })
  value = 1;
}

@ObjectType()
class Page {
  @Field(() => [Row], { name: "items", cost: 0 })
  data!: Row[];
}

const rows = vi.fn(() => [new Row()]);

@Resolver()
class PageResolver {
  @Query(() => Page, {
    cost: 2,
    listSize: { assumedSize: 5, sizedFields: ["items"] },
  })
  page(): Page {
    return { data: rows() };
  }

  @Query(() => [Row], { cost: 2, listSize: { assumedSize: 5 } })
  list() {
    return [new Row()];
  }

  @Query(() => [Row], { cost: 2, listSize: { assumedSize: 5 } })
  *stream() {
    yield new Row();
  }
}

let app: INestApplication | undefined;
let http: ReturnType<typeof request>;
beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        introspection: true,
        // Force a second estimation pass only for queries that select list.
        transformSchema: (schema) =>
          mapSchema(schema, {
            [MapperKind.QUERY_ROOT_FIELD]: (field, name) =>
              name === "list"
                ? withFieldArgsTransform(field, (args) => args)
                : undefined,
          }),
      }),
      GraphQLRateLimitModule.forRoot({ getId: () => crypto.randomUUID() }),
    ],
    providers: [PageResolver],
  }).compile();
  try {
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    http = request(app.getHttpServer());
  } catch (error) {
    await (app ?? moduleRef).close();
    app = undefined;
    throw error;
  }
});

afterAll(async () => {
  await app?.close();
});

it("charges renamed rows once even when omitted or selected under multiple aliases", async () => {
  await fc.assert(
    fc.property(fc.nat(5), fc.nat(3), async (returned, aliases) => {
      rows.mockReturnValueOnce(
        Array.from({ length: returned }, () => new Row()),
      );
      const fields = Array.from(
        { length: aliases },
        (_, i) => `a${i}:items{value}`,
      );
      const response = await http
        .post("/graphql")
        .send({
          query: `{ page { __typename ${fields.join(" ")} } }`,
        })
        .expect(200);
      expect(response.body.errors).toBeUndefined();
      const perRow = 1 + aliases * 2;
      expect(response.body.extensions.cost).toMatchObject({
        requestedQueryCost: 2 + 5 * perRow,
        actualQueryCost: 2 + returned * perRow,
      });
    }),
    {
      numRuns: 15,
      examples: [
        [1, 0],
        [3, 0],
        [3, 2],
        [0, 1],
      ],
    },
  );
});

it("keeps the reservation without consuming a one-shot iterable", async () => {
  const response = await http
    .post("/graphql")
    .send({ query: "{ stream { value } }" })
    .expect(200);
  expect(response.body).toMatchObject({
    data: { stream: [{ value: 1 }] },
    extensions: { cost: { requestedQueryCost: 17, actualQueryCost: 17 } },
  });
});

it("keeps merged introspection costs while refunding unused rows", async () => {
  const response = await http
    .post("/graphql")
    .send({
      query: `{
        schema: __schema { queryType { name } }
        schema: __schema { queryType { name } }
        __type(name: "Page") { name }
        list { value }
      }`,
    })
    .expect(200);
  expect(response.body).toMatchObject({
    data: {
      schema: { queryType: { name: "Query" } },
      __type: { name: "Page" },
    },
    extensions: { cost: { requestedQueryCost: 20, actualQueryCost: 8 } },
  });
});
