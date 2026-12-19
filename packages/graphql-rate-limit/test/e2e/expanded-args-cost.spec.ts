import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  Args,
  Field,
  GraphQLModule,
  GraphQLSchemaTransformer,
  ID,
  Int,
  Mutation,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
  Subscription,
  withFieldArgsTransform,
} from "@nest-boot/graphql";
import { NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { GraphQLError, type GraphQLSchema } from "graphql";
import request from "supertest";

import { MemoryGraphQLRateLimitDriver } from "../../src/drivers/index.js";
import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";
import { sseEvents } from "../sse-events.fixture.js";

@ObjectType({
  complexity: {
    estimate: ({ args, childComplexity }) =>
      (args.factor as number) * childComplexity,
    actual: ({ args, childComplexity }) =>
      (args.factor as number) + childComplexity,
  },
})
class Summary {
  @Field(() => String, { complexity: 2 })
  title!: string;
}

const write = vi.fn();

@Resolver()
class SummaryResolver {
  @Query(() => Summary)
  summary(
    @Args("factor", { type: () => Int }) _factor: number,
    @Args("savedFactor", { type: () => Int, nullable: true }) _saved?: number,
  ) {
    return { title: String(_factor) };
  }

  @Mutation(() => Summary, { name: "summary" })
  updateSummary(
    @Args("factor", { type: () => Int }) _factor: number,
    @Args("savedFactor", { type: () => Int, nullable: true }) _saved?: number,
  ) {
    write();
    return { title: String(_factor) };
  }
}

const prepare = vi.fn(async (args: Readonly<Record<string, unknown>>) =>
  args.savedFactor == null ? args : { ...args, factor: args.savedFactor },
);

class SummaryTransformer extends GraphQLSchemaTransformer {
  transform(schema: GraphQLSchema) {
    return mapSchema(schema, {
      [MapperKind.OBJECT_FIELD]: (field, name) =>
        name === "summary" ? withFieldArgsTransform(field, prepare) : undefined,
    });
  }
}

it("prices prepared arguments using the selected children and settles using the effective arguments", async () => {
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      GraphQLRateLimitModule.forRoot({ maxComplexity: 18 }),
    ],
    providers: [SummaryResolver, SummaryTransformer],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    const query = async (factor: number, saved: number, status = 200) => {
      const response = await request(app.getHttpServer())
        .post("/graphql")
        .send({
          query: `{ summary(factor: ${factor}, savedFactor: ${saved}) { title } }`,
        })
        .expect(status);
      return response.body as {
        extensions: {
          cost: { requestedQueryCost: number; actualQueryCost: number };
        };
        errors?: { extensions: { code: string } }[];
      };
    };
    prepare.mockClear();
    await query(10, 2, 429);
    expect(prepare).not.toHaveBeenCalled();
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
      data: { a: { title: "2" }, b: { title: "3" } },
      extensions: { cost: { requestedQueryCost: 10, actualQueryCost: 9 } },
    });
    prepare.mockClear();
    const mergedMutation = await request(app.getHttpServer())
      .post("/graphql")
      .send({
        query: `mutation {
          report: summary(factor: 1, savedFactor: 2) { title }
          report: summary(factor: 1, savedFactor: 2) { other: title }
        }`,
      })
      .expect(200);
    expect(prepare).toHaveBeenCalledOnce();
    expect(mergedMutation.body).toMatchObject({
      data: { report: { title: "2", other: "2" } },
      extensions: { cost: { requestedQueryCost: 18, actualQueryCost: 16 } },
    });
    const reduced = await query(4, 2);
    expect(reduced.errors).toBeUndefined();
    expect(reduced.extensions.cost).toMatchObject({
      requestedQueryCost: 4,
      actualQueryCost: 4,
    });
    expect((await query(1, 10, 429)).errors?.[0]?.extensions.code).toBe(
      "TOO_MANY_REQUESTS",
    );
  } finally {
    await app.close();
  }
});

@ObjectType()
class Group {
  @Field(() => ID)
  id!: number;
}

const resolvedSummary = vi.fn(() => ({ title: "Summary" }));

@Resolver(() => Group)
class GroupResolver {
  @Subscription(() => Group)
  async *changed() {
    yield { changed: { id: Promise.resolve(null) } };
    yield { changed: { id: 2 } };
  }

  @Query(() => [Group], {
    complexity: {
      estimate: ({ args, childComplexity }) =>
        (args.first as number) * childComplexity,
      actual: ({ childComplexity }) => childComplexity,
    },
  })
  groups(@Args("first", { type: () => Int }) first: number) {
    return Array.from({ length: Math.min(first, 2) }, () => ({
      id: Promise.resolve(null),
    }));
  }

  @ResolveField(() => Summary, { nullable: true })
  summary(
    @Args("factor", { type: () => Int }) _factor: number,
    @Args("savedFactor", { type: () => Int, nullable: true }) _saved?: number,
  ) {
    return resolvedSummary();
  }
}

it("prepares a shared fragment once and prices every requested parent before resolution", async () => {
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      GraphQLRateLimitModule.forRoot({ maxComplexity: 24 }),
    ],
    providers: [GroupResolver, SummaryTransformer],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    const run = async (
      first: number,
      factor: number,
      saved: number,
      status = 200,
    ) => {
      resolvedSummary.mockClear();
      const response = await request(app.getHttpServer())
        .post("/graphql")
        .send({
          query: `{ a: groups(first: ${first}) { ...Details } b: groups(first: ${first}) { ...Details } }
        fragment Details on Group { summary(factor: ${factor}, savedFactor: ${saved}) { title } }`,
        })
        .expect(status);
      return response.body as {
        extensions: {
          cost: { requestedQueryCost: number; actualQueryCost: number };
        };
        errors?: { extensions: { code: string } }[];
      };
    };
    const direct = await run(2, 3, 3);
    prepare.mockClear();
    const expanded = await run(2, 1, 3);
    expect(prepare).toHaveBeenCalledOnce();
    expect(expanded.errors).toBeUndefined();
    expect(expanded.extensions.cost).toMatchObject({
      requestedQueryCost: 24,
      actualQueryCost: 20,
    });
    expect(expanded.extensions.cost.requestedQueryCost).toBe(
      direct.extensions.cost.requestedQueryCost,
    );
    expect(resolvedSummary).toHaveBeenCalledTimes(4);
    const shortPage = await run(3, 1, 2);
    expect(shortPage.extensions.cost).toMatchObject({
      requestedQueryCost: 24,
      actualQueryCost: 16,
    });
    const empty = await run(0, 1, 100);
    expect(empty.extensions.cost).toMatchObject({
      requestedQueryCost: 0,
      actualQueryCost: 0,
    });
    expect(resolvedSummary).not.toHaveBeenCalled();
    const rejected = await run(2, 1, 4, 429);
    expect(rejected.errors?.[0]?.extensions.code).toBe("TOO_MANY_REQUESTS");
    expect(resolvedSummary).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
});

it("rejects the entire prepared operation without a partial charge", async () => {
  const driver = new MemoryGraphQLRateLimitDriver();
  const adjust = vi.spyOn(driver, "adjust");
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      GraphQLRateLimitModule.forRoot({
        driver,
        maxComplexity: 12,
        maximumAvailable: 4,
      }),
    ],
    providers: [GroupResolver, SummaryTransformer],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    resolvedSummary.mockClear();
    const response = await request(app.getHttpServer())
      .post("/graphql")
      .send({
        query:
          "{ groups(first: 1) { summary(factor: 1, savedFactor: 4) { title } } }",
      })
      .expect(429);
    expect(response.body.errors).toMatchObject([
      { extensions: { code: "TOO_MANY_REQUESTS" } },
    ]);
    expect(resolvedSummary).not.toHaveBeenCalled();
    expect(adjust.mock.calls.map(([input]) => input.points)).toEqual([-8]);
    expect(await adjust.mock.results[0].value).toMatchObject({
      blocked: true,
      currentlyAvailable: 4,
    });
  } finally {
    await app.close();
  }
});

it("checks expanded arguments before resolving each subscription event", async () => {
  const driver = new MemoryGraphQLRateLimitDriver();
  const adjust = vi.spyOn(driver, "adjust");
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      GraphQLRateLimitModule.forRoot({ driver, maxComplexity: 8 }),
    ],
    providers: [GroupResolver, SummaryTransformer],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    const subscribe = async (factor: number, sibling = "") => {
      const response = await request(app.getHttpServer())
        .post("/graphql")
        .set("Accept", "text/event-stream")
        .send({
          query: `subscription { changed { summary(factor: 1, savedFactor: ${factor}) { title } ${sibling} } }`,
        })
        .expect(200);
      return response.text;
    };
    resolvedSummary.mockClear();
    const rejected = await subscribe(5);
    expect(rejected).toContain("TOO_MANY_REQUESTS");
    const base = { requestedQueryCost: 11, actualQueryCost: 0 };
    expect(sseEvents(rejected)).toMatchObject([
      { extensions: { cost: base } },
      { extensions: { cost: base } },
    ]);
    expect(resolvedSummary).not.toHaveBeenCalled();
    expect(adjust).not.toHaveBeenCalled();
    prepare.mockClear();
    const expanded = await subscribe(3);
    expect(prepare).toHaveBeenCalledTimes(2);
    expect(expanded).not.toContain("errors");
    const settled = { requestedQueryCost: 7, actualQueryCost: 6 };
    expect(sseEvents(expanded)).toMatchObject([
      { extensions: { cost: settled } },
      { extensions: { cost: settled } },
    ]);
    expect(adjust.mock.calls.map(([input]) => input.points)).toEqual([
      -7, 1, -7, 1,
    ]);
    expect(resolvedSummary).toHaveBeenCalledTimes(2);
    resolvedSummary.mockClear();
    adjust.mockClear();
    prepare.mockRejectedValueOnce(new NotFoundException("View not found"));
    prepare.mockResolvedValueOnce({ factor: 2 });
    const recovered = await subscribe(3);
    expect(sseEvents(recovered)).toMatchObject([
      {
        errors: [{ extensions: { code: "NOT_FOUND" } }],
        extensions: { cost: { actualQueryCost: 0 } },
      },
      { extensions: { cost: { requestedQueryCost: 5, actualQueryCost: 5 } } },
    ]);
    expect(adjust.mock.calls.map(([input]) => input.points)).toEqual([-5]);
    resolvedSummary.mockClear();
    const concurrent = await subscribe(
      2,
      "other: summary(factor: 1, savedFactor: 3) { title }",
    );
    expect(concurrent).toContain("TOO_MANY_REQUESTS");
    expect(resolvedSummary).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
});

it("prepares only selected fields and rejects a whole mutation before its first write", async () => {
  const driver = new MemoryGraphQLRateLimitDriver();
  const adjust = vi.spyOn(driver, "adjust");
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true, debug: false }),
      GraphQLRateLimitModule.forRoot({ driver, maxComplexity: 26 }),
    ],
    providers: [SummaryResolver, SummaryTransformer],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    write.mockClear();
    const post = (include: boolean) =>
      request(app.getHttpServer())
        .post("/graphql")
        .send({
          query: `mutation Change($include: Boolean!, $factor: Int = 5) {
        a: summary(factor: 2) { title }
        b: summary(factor: 1, savedFactor: $factor) @include(if: $include) { title }
      }`,
          variables: { include },
        });
    prepare.mockClear();
    await post(true).expect(429);
    expect(write).not.toHaveBeenCalled();
    expect(adjust).not.toHaveBeenCalled();
    expect(prepare).toHaveBeenCalledTimes(2);
    prepare.mockClear();
    const skipped = await post(false).expect(200);
    expect(skipped.body).toMatchObject({ data: { a: { title: "2" } } });
    expect(write).toHaveBeenCalledOnce();
    expect(prepare).toHaveBeenCalledOnce();
    expect(adjust).toHaveBeenCalledOnce();
    prepare.mockRejectedValueOnce(new NotFoundException("View not found"));
    const missing = await post(false);
    expect(missing.body.errors).toMatchObject([
      { extensions: { code: "NOT_FOUND" } },
    ]);
    expect(missing.status).toBe(404);
    prepare.mockRejectedValueOnce(
      new GraphQLError("Invalid saved filter", {
        extensions: { code: "BAD_USER_INPUT", http: { status: 400 } },
      }),
    );
    const invalid = await post(false).expect(400);
    expect(invalid.body).toMatchObject({
      errors: [{ extensions: { code: "BAD_USER_INPUT" } }],
    });
    prepare.mockRejectedValueOnce(new Error("private view details"));
    const failed = await post(false).expect(500);
    expect(failed.body).toMatchObject({
      errors: [{ message: "Internal server error" }],
    });
    expect(adjust).toHaveBeenCalledOnce();
    expect(write).toHaveBeenCalledOnce();
  } finally {
    await app.close();
  }
});
