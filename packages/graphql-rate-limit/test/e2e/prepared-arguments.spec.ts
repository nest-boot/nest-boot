import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  Args,
  ArgsType,
  Field,
  type FieldArgsTransform,
  GraphQLModule,
  ID,
  Int,
  Mutation,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
  withFieldArgsTransform,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";
import * as fc from "fast-check";
import request from "supertest";

import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";

@ArgsType()
class ScoreArgs {
  @Field(() => Int)
  factor!: number;

  @Field(() => [Int])
  values!: number[];
}

@ObjectType()
class Row {
  @Field(() => ID)
  id!: number;
}

const write = vi.fn((id: number) => ({ id }));

@Resolver(() => Row)
class RowResolver {
  @Mutation(() => Row, { nullable: true })
  save(@Args("id", { type: () => Int }) id: number) {
    return write(id);
  }

  @Query(() => [Row], {
    complexity: {
      estimate: ({ childComplexity }) => 2 * childComplexity,
      actual: ({ childComplexity }) => childComplexity,
    },
  })
  rows() {
    return [{ id: 1 }, { id: 2 }];
  }

  @ResolveField(() => Int, {
    complexity: ({ args }) => {
      const { factor, values } = args as ScoreArgs;
      return factor * values.length;
    },
  })
  score(@Args() args: ScoreArgs) {
    const result = args.factor * args.values.length;
    args.factor++;
    args.values.push(0);
    return result;
  }
}

/**
 * @param prepare Optional argument transform for the score field.
 * @param limit Whether to enable rate limiting.
 * @returns A Nest application that prices and executes the same rows.
 */
async function createApp(prepare?: FieldArgsTransform, limit = true) {
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        transformSchema: (schema) =>
          mapSchema(schema, {
            [MapperKind.OBJECT_FIELD]: (field, name) =>
              prepare && name === "score"
                ? withFieldArgsTransform(field, prepare)
                : undefined,
          }),
      }),
      ...(limit
        ? [GraphQLRateLimitModule.forRoot({ getId: () => crypto.randomUUID() })]
        : []),
    ],
    providers: [RowResolver],
  }).compile();
  return module.createNestApplication({ logger: false });
}

it.each([true, false])(
  "isolates row arguments and settlement (prepared=%s)",
  async (prepared) => {
    const prepare = vi.fn(async (args: Readonly<Record<string, unknown>>) => ({
      ...args,
      factor: 3,
    }));
    const app = await createApp(prepared ? prepare : undefined);
    try {
      await app.init();
      const http = request(app.getHttpServer());
      await fc.assert(
        fc.property(
          fc.array(fc.integer({ min: 0, max: 100 }), { maxLength: 10 }),
          async (values) => {
            const score = (prepared ? 3 : 1) * values.length;
            for (const body of [
              {
                query: `{ rows { score(factor: 1, values: ${JSON.stringify(values)}) } }`,
              },
              {
                query:
                  "query ($values: [Int!]!) { rows { score(factor: 1, values: $values) } }",
                variables: { values },
              },
            ]) {
              prepare.mockClear();
              const response = await http
                .post("/graphql")
                .send(body)
                .expect(200);
              expect(prepare).toHaveBeenCalledTimes(prepared ? 1 : 0);
              expect(response.body).toMatchObject({
                data: { rows: [{ score }, { score }] },
                extensions: {
                  cost: {
                    requestedQueryCost: 2 * score,
                    actualQueryCost: 2 * score,
                  },
                },
              });
            }
          },
        ),
        { numRuns: 25, examples: [[[]], [[0]], [[1, 2]]] },
      );
    } finally {
      await app.close();
    }
  },
);

it("prepares a merged nested selection once across all rows without a limiter", async () => {
  const prepare = vi.fn<FieldArgsTransform>((args) => ({ ...args, factor: 3 }));
  const app = await createApp(prepare, false);
  try {
    await app.init();
    const response = await request(app.getHttpServer())
      .post("/graphql")
      .send({
        query:
          "{ rows { ...RowFields ...RowFields } } fragment RowFields on Row { score(factor: 1, values: [1, 2]) }",
      })
      .expect(200);
    expect(response.body).toEqual({
      data: { rows: [{ score: 6 }, { score: 6 }] },
    });
    expect(prepare).toHaveBeenCalledOnce();
  } finally {
    await app.close();
  }
});

it("prices and resolves each merged fragment selection independently of alias order", async () => {
  const app = await createApp((args, { fieldNodes }) => ({
    ...args,
    factor: fieldNodes.length,
  }));
  try {
    await app.init();
    const score = "score(factor: 1, values: [1])";
    const a = `a: rows { ...Base ${score} }`;
    const b = "b: rows { ...Base }";
    for (const selections of [`${a} ${b}`, `${b} ${a}`]) {
      const response = await request(app.getHttpServer())
        .post("/graphql")
        .send({ query: `{ ${selections} } fragment Base on Row { ${score} }` })
        .expect(200);
      expect(response.body).toMatchObject({
        data: {
          a: [{ score: 2 }, { score: 2 }],
          b: [{ score: 1 }, { score: 1 }],
        },
        extensions: { cost: { requestedQueryCost: 6, actualQueryCost: 6 } },
      });
    }
  } finally {
    await app.close();
  }
});

it.each([false, true])(
  "leaves a bad field argument to Yoga and skips its nested transforms (limit=%s)",
  async (limit) => {
    const prepare = vi.fn<FieldArgsTransform>((args) => args);
    const app = await createApp(prepare, limit);
    try {
      await app.init();
      write.mockClear();
      const send = (type: string) =>
        request(app.getHttpServer())
          .post("/graphql")
          .send({
            query: `mutation ($id: ${type} = 2) {
            first: save(id: 1) { score(factor: 2, values: [1]) }
            second: save(id: $id) { score(factor: 3, values: [2]) }
          }`,
            variables: { id: null },
          });

      // Null for a non-null variable rejects the whole operation.
      await send("Int!").expect(400);
      expect(prepare).not.toHaveBeenCalled();
      expect(write).not.toHaveBeenCalled();

      // A nullable variable with a default can reach a non-null field argument.
      const response = await send("Int").expect(200);
      expect(write.mock.calls).toEqual([[1]]);
      expect(prepare).toHaveBeenCalledOnce();
      expect(response.body).toMatchObject({
        data: { first: { score: 2 }, second: null },
        errors: [{ path: ["second"] }],
      });
      if (limit) {
        expect(response.body.extensions.cost).toMatchObject({
          requestedQueryCost: 12,
          actualQueryCost: 12,
        });
      }
    } finally {
      await app.close();
    }
  },
);
