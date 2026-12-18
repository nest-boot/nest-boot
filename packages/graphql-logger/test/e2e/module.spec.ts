import {
  Field,
  GraphQLModule,
  ObjectType,
  Query,
  Resolver,
  Subscription,
} from "@nest-boot/graphql";
import { Logger, LoggerModule } from "@nest-boot/logger";
import { type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { GraphQLLoggerModule } from "../../src/index.js";

@ObjectType()
class TestResult {
  @Field(() => String)
  message!: string;
}

@Resolver()
class TestResolver {
  @Query(() => TestResult)
  hello(): TestResult {
    return { message: "world" };
  }

  @Subscription(() => String)
  async *updates() {
    yield { updates: "one" };
    yield { updates: "two" };
  }
}

interface GraphQLResponse {
  data?: { hello: { message: string } };
  errors?: { message: string }[];
}

describe("GraphQLLoggerModule - e2e", () => {
  let app: INestApplication;

  afterEach(async () => {
    await app?.close();
  });

  const assign = vi.fn();

  beforeEach(async () => {
    assign.mockClear();
    const moduleRef = await Test.createTestingModule({
      imports: [
        LoggerModule.forRoot({ enabled: false }),
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          graphiql: false,
          path: "/graphql",
        }),
        GraphQLLoggerModule.forRoot({}),
      ],
      providers: [TestResolver],
    })
      .overrideProvider(Logger)
      .useValue({ assign })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  it("records operation metadata from a real Apollo request", async () => {
    const response = await request(app.getHttpServer())
      .post("/graphql")
      .send({
        operationName: "HelloOperation",
        query: "query HelloOperation { hello { message } }",
      })
      .expect(200);
    const body = response.body as GraphQLResponse;

    expect(body.errors).toBeUndefined();
    expect(body.data).toEqual({ hello: { message: "world" } });
    expect(assign).toHaveBeenCalledOnce();
    expect(assign).toHaveBeenCalledWith({
      operation: {
        id: expect.any(String),
        name: "HelloOperation",
        type: "query",
      },
    });
  });

  it("records a subscription once across multiple SSE events", async () => {
    const response = await request(app.getHttpServer())
      .post("/graphql")
      .set("Accept", "text/event-stream")
      .send({ query: "subscription Feed { updates }" })
      .expect(200);
    const events = response.text
      .split("\n")
      .filter((line) => line.startsWith("data: {"))
      .map((line) => JSON.parse(line.slice(6)) as unknown);
    expect(events).toEqual([
      { data: { updates: "one" } },
      { data: { updates: "two" } },
    ]);
    expect(assign).toHaveBeenCalledOnce();
    expect(assign).toHaveBeenCalledWith({
      operation: { id: expect.any(String), name: "Feed", type: "subscription" },
    });
  });
});
