import {
  Args,
  Field,
  type FieldComplexityEstimatorArgs,
  GraphQLModule,
  GraphQLRootQueryFeature,
  Int,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";

@ObjectType()
class Summary {
  @Field(() => String, { complexity: 2 })
  title!: string;

  static complexity({
    args,
    childComplexity,
    resolved,
  }: FieldComplexityEstimatorArgs<Summary>) {
    return (args.factor as number) * (resolved ? 1 : childComplexity);
  }
}

@Resolver()
class SummaryResolver {
  @Query(() => Summary)
  summary(
    @Args("factor", { type: () => Int }) _factor: number,
    @Args("savedFactor", { type: () => Int, nullable: true }) _saved?: number,
  ) {
    return { title: "Summary" };
  }
}

it("prices prepared arguments using the selected children and settles using the effective arguments", async () => {
  const feature: GraphQLRootQueryFeature = {
    configure: vi.fn(),
    prepareArgs: () => async (args) => {
      if (args.savedFactor == null) {
        return args;
      }
      return { ...args, factor: args.savedFactor };
    },
  };
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      GraphQLRateLimitModule.forRoot({ maxComplexity: 10 }),
    ],
    providers: [
      SummaryResolver,
      { provide: GraphQLRootQueryFeature, useValue: feature },
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    const query = async (factor: number, saved: number) => {
      const response = await request(app.getHttpServer())
        .post("/graphql")
        .send({
          query: `{ summary(factor: ${factor}, savedFactor: ${saved}) { title } }`,
        })
        .expect(200);
      return response.body as {
        extensions: {
          cost: { requestedQueryCost: number; actualQueryCost: number };
        };
        errors?: { extensions: { code: string } }[];
      };
    };
    const increased = await query(1, 4);
    expect(increased.errors).toBeUndefined();
    expect(increased.extensions.cost).toMatchObject({
      requestedQueryCost: 8,
      actualQueryCost: 6,
    });
    const aliased = await request(app.getHttpServer())
      .post("/graphql")
      .send({
        query:
          "{ a: summary(factor: 1, savedFactor: 2) { title } b: summary(factor: 1, savedFactor: 3) { title } }",
      })
      .expect(200);
    expect(aliased.body).toMatchObject({
      data: { a: { title: "Summary" }, b: { title: "Summary" } },
      extensions: { cost: { requestedQueryCost: 10, actualQueryCost: 9 } },
    });
    const reduced = await query(4, 1);
    expect(reduced.errors).toBeUndefined();
    expect(reduced.extensions.cost).toMatchObject({
      requestedQueryCost: 8,
      actualQueryCost: 3,
    });
    expect((await query(1, 6)).errors?.[0]?.extensions.code).toBe(
      "TOO_MANY_REQUESTS",
    );
  } finally {
    await app.close();
  }
});
