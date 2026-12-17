import {
  GraphQLModule,
  Int,
  Query,
  Resolver,
  Subscription,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { MemoryGraphQLRateLimitDriver } from "../../src/drivers/index.js";
import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";

const resolve = vi.fn((value: number) => value);

@Resolver()
class CounterResolver {
  @Query(() => Int)
  count() {
    return 0;
  }

  @Subscription(() => Int, {
    filter: (value: number) => value > 0,
    resolve,
  })
  async *changed() {
    yield 0;
    yield 1;
    yield 2;
    yield 3;
  }
}

it("charges each delivered event before resolving it and skips filtered events", async () => {
  const driver = new MemoryGraphQLRateLimitDriver();
  const update = vi.spyOn(driver, "update");
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      GraphQLRateLimitModule.forRoot({
        driver,
        defaultComplexity: 5,
        maxComplexity: 5,
        maximumAvailable: 10,
        restoreRate: 0.01,
      }),
    ],
    providers: [CounterResolver],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    const response = await request(app.getHttpServer())
      .post("/graphql")
      .set("Accept", "text/event-stream")
      .send({ query: "subscription { changed }" })
      .expect(200);
    expect(update.mock.calls.map(([input]) => input.points)).toEqual([5, 5, 5]);
    expect(resolve.mock.calls.map(([value]) => value)).toEqual([1, 2]);
    expect(response.text).toContain('"changed":1');
    expect(response.text).toContain('"changed":2');
    expect(response.text).toContain("TOO_MANY_REQUESTS");
  } finally {
    await app.close();
  }
});
