import { EventEmitter, once } from "node:events";
import { setImmediate } from "node:timers/promises";

import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  Args,
  Field,
  type FieldComplexityEstimatorArgs,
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
import { Test } from "@nestjs/testing";
import type { GraphQLSchema } from "graphql";
import request from "supertest";

import { MemoryGraphQLRateLimitDriver } from "../../src/drivers/index.js";
import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";
import { sseEvents } from "../sse-events.fixture.js";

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

  @Mutation(() => Summary, { name: "summary", mutationComplexity: 1 })
  updateSummary(
    @Args("factor", { type: () => Int }) _factor: number,
    @Args("savedFactor", { type: () => Int, nullable: true }) _saved?: number,
  ) {
    return { title: "Summary" };
  }
}

class SummaryTransformer extends GraphQLSchemaTransformer {
  transform(schema: GraphQLSchema) {
    return mapSchema(schema, {
      [MapperKind.OBJECT_FIELD]: (field, name) =>
        name === "summary"
          ? withFieldArgsTransform(field, (args) =>
              args.savedFactor == null
                ? args
                : { ...args, factor: args.savedFactor },
            )
          : undefined,
    });
  }
}

it("prices prepared arguments using the selected children and settles using the effective arguments", async () => {
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      GraphQLRateLimitModule.forRoot({ maxComplexity: 10 }),
    ],
    providers: [SummaryResolver, SummaryTransformer],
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
    const mergedMutation = await request(app.getHttpServer())
      .post("/graphql")
      .send({
        query: `mutation {
          report: summary(factor: 1, savedFactor: 2) { title }
          report: summary(factor: 1, savedFactor: 2) { other: title }
        }`,
      })
      .expect(200);
    expect(mergedMutation.body).toMatchObject({
      data: { report: { title: "Summary", other: "Summary" } },
      extensions: { cost: { requestedQueryCost: 9, actualQueryCost: 7 } },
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
    complexity: ({ args, childComplexity, resolved }) =>
      resolved ? 0 : (args.first as number) * childComplexity,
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

it("reserves each nested expansion once per returned parent and enforces a shared limit before resolution", async () => {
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
    const run = async (first: number, factor: number, saved: number) => {
      resolvedSummary.mockClear();
      const response = await request(app.getHttpServer())
        .post("/graphql")
        .send({
          query: `{ a: groups(first: ${first}) { ...Details } b: groups(first: ${first}) { ...Details } }
        fragment Details on Group { summary(factor: ${factor}, savedFactor: ${saved}) { title } }`,
        })
        .expect(200);
      return response.body as {
        extensions: {
          cost: { requestedQueryCost: number; actualQueryCost: number };
        };
        errors?: { extensions: { code: string } }[];
      };
    };
    const direct = await run(2, 3, 3);
    const expanded = await run(2, 1, 3);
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
      requestedQueryCost: 20,
      actualQueryCost: 16,
    });
    const empty = await run(0, 1, 100);
    expect(empty.extensions.cost).toMatchObject({
      requestedQueryCost: 0,
      actualQueryCost: 0,
    });
    expect(resolvedSummary).not.toHaveBeenCalled();
    const rejected = await run(2, 1, 4);
    expect(rejected.errors?.[0]?.extensions.code).toBe("TOO_MANY_REQUESTS");
    expect(resolvedSummary).toHaveBeenCalledTimes(2);
    expect(rejected.extensions.cost).toMatchObject({
      requestedQueryCost: 20,
      actualQueryCost: 20,
    });
  } finally {
    await app.close();
  }
});

it("keeps the initial reservation when the expanded field exceeds the available points", async () => {
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      GraphQLRateLimitModule.forRoot({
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
      .expect(200);
    expect(response.body.errors).toMatchObject([
      { extensions: { code: "TOO_MANY_REQUESTS" } },
    ]);
    expect(resolvedSummary).not.toHaveBeenCalled();
    expect(response.body.extensions.cost).toMatchObject({
      requestedQueryCost: 2,
      actualQueryCost: 2,
      throttleStatus: { currentlyAvailable: 2, blocked: true },
    });
  } finally {
    await app.close();
  }
});

it("checks expanded arguments before resolving each subscription event", async () => {
  const driver = new MemoryGraphQLRateLimitDriver();
  const update = vi.spyOn(driver, "update");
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
    const base = { requestedQueryCost: 3, actualQueryCost: 3 };
    expect(sseEvents(rejected)).toMatchObject([
      { extensions: { cost: base } },
      { extensions: { cost: base } },
    ]);
    expect(resolvedSummary).not.toHaveBeenCalled();
    update.mockClear();
    const expanded = await subscribe(3);
    expect(expanded).not.toContain("errors");
    const settled = { requestedQueryCost: 7, actualQueryCost: 6 };
    expect(sseEvents(expanded)).toMatchObject([
      { extensions: { cost: settled } },
      { extensions: { cost: settled } },
    ]);
    expect(update.mock.calls.map(([input]) => input.points)).toEqual([
      3, 4, -1, 3, 4, -1,
    ]);
    expect(resolvedSummary).toHaveBeenCalledTimes(2);
    resolvedSummary.mockClear();
    const concurrent = await subscribe(
      2,
      "other: summary(factor: 1, savedFactor: 3) { title }",
    );
    expect(concurrent).toContain("TOO_MANY_REQUESTS");
    expect(resolvedSummary).toHaveBeenCalledTimes(2);
  } finally {
    await app.close();
  }
});

it("keeps the reservation and cancels unstarted fields after a non-null query error", async () => {
  const gate = new EventEmitter();
  const driver = new MemoryGraphQLRateLimitDriver();
  const update = vi.spyOn(driver, "update");
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        transformSchema: (schema) =>
          mapSchema(schema, {
            [MapperKind.OBJECT_FIELD]: (field, name) =>
              name === "summary"
                ? withFieldArgsTransform(field, async (args) => {
                    await once(gate, "release");
                    return { ...args, factor: 3 };
                  })
                : undefined,
          }),
      }),
      GraphQLRateLimitModule.forRoot({ driver }),
    ],
    providers: [GroupResolver],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    resolvedSummary.mockClear();
    const response = await request(app.getHttpServer())
      .post("/graphql")
      .send({ query: "{groups(first: 1) { summary(factor: 1) { title } id }}" })
      .expect(200);
    expect(response.body.errors).toMatchObject([{ path: ["groups", 0, "id"] }]);
    expect(response.body.extensions.cost).toMatchObject({
      requestedQueryCost: 2,
      actualQueryCost: 2,
    });
    expect(gate.listenerCount("release")).toBe(1);
    gate.emit("release");
    await setImmediate();
    expect(update.mock.calls.map(([input]) => input.points)).toEqual([2]);
    expect(resolvedSummary).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
});

it("discards late argument expansions after a non-null sibling ends an event", async () => {
  const gate = new EventEmitter();
  let first = true;
  class DelayedTransformer extends GraphQLSchemaTransformer {
    transform(schema: GraphQLSchema) {
      return mapSchema(schema, {
        [MapperKind.OBJECT_FIELD]: (field, name) => {
          if (name !== "summary") {
            return;
          }
          return withFieldArgsTransform(field, async (args) => {
            if (first) {
              first = false;
              await once(gate, "second");
            } else {
              gate.emit("second");
              await setImmediate();
            }
            return { ...args, factor: 3 };
          });
        },
      });
    }
  }
  const driver = new MemoryGraphQLRateLimitDriver();
  const update = vi.spyOn(driver, "update");
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      GraphQLRateLimitModule.forRoot({ driver, maxComplexity: 7 }),
    ],
    providers: [GroupResolver, DelayedTransformer],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    resolvedSummary.mockClear();
    const response = await request(app.getHttpServer())
      .post("/graphql")
      .set("Accept", "text/event-stream")
      .send({
        query: "subscription { changed { summary(factor: 1) { title } id } }",
      })
      .expect(200);
    expect(sseEvents(response.text)).toMatchObject([
      {
        errors: [{ path: ["changed", "id"] }],
        extensions: { cost: { actualQueryCost: 3 } },
      },
      {
        data: { changed: { id: "2", summary: { title: "Summary" } } },
        extensions: { cost: { requestedQueryCost: 7, actualQueryCost: 6 } },
      },
    ]);
    expect(update.mock.calls.map(([input]) => input.points)).toEqual([
      3, 3, 4, -1,
    ]);
    expect(resolvedSummary).toHaveBeenCalledOnce();
  } finally {
    await app.close();
  }
});
