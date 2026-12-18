import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  Args,
  ArgsType,
  Field,
  GraphQLModule,
  ID,
  Int,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
  withFieldArgsTransform,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";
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

@Resolver(() => Row)
class RowResolver {
  @Query(() => [Row], {
    complexity: ({ childComplexity, resolved }) =>
      resolved ? 0 : 2 * childComplexity,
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

it("prepares the field once and isolates each row from the other row and settlement", async () => {
  const prepare = vi.fn(async (args: Readonly<Record<string, unknown>>) => ({
    ...args,
    factor: 3,
  }));
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        transformSchema: (schema) =>
          mapSchema(schema, {
            [MapperKind.OBJECT_FIELD]: (field, name) =>
              name === "score"
                ? withFieldArgsTransform(field, prepare)
                : undefined,
          }),
      }),
      GraphQLRateLimitModule.forRoot(),
    ],
    providers: [RowResolver],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    const response = await request(app.getHttpServer())
      .post("/graphql")
      .send({ query: "{ rows { score(factor: 1, values: [1, 2]) } }" })
      .expect(200);
    expect(prepare).toHaveBeenCalledOnce();
    expect(response.body).toMatchObject({
      data: { rows: [{ score: 6 }, { score: 6 }] },
      extensions: { cost: { requestedQueryCost: 12, actualQueryCost: 12 } },
    });
  } finally {
    await app.close();
  }
});
