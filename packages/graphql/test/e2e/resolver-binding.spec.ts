import { Test } from "@nestjs/testing";
import { graphql } from "graphql/index.js";
import { createClient } from "graphql-ws";

import {
  Field,
  type FieldMiddleware,
  GraphQLModule,
  GraphQLSchemaHost,
  HideField,
  Int,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
  Subscription,
} from "../../src/index.js";

it("binds inherited field resolvers and runs each middleware once in order", async () => {
  const calls: string[] = [];
  const record =
    (name: string): FieldMiddleware =>
    (_, next) => {
      calls.push(name);
      return next();
    };

  @ObjectType({ isAbstract: true })
  class Account {
    @Field(() => String, { middleware: [record("model")] })
    label!: string;

    @HideField()
    token!: string;
  }

  @ObjectType()
  class Member extends Account {}

  @Resolver(() => Account)
  class AccountResolver {
    @Query(() => Member)
    member() {
      return { label: "stored", token: "internal" };
    }

    @ResolveField(() => String, { middleware: [record("handler")] })
    label() {
      calls.push("resolve");
      return "public";
    }
  }

  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        buildSchemaOptions: { fieldMiddleware: [record("global")] },
      }),
    ],
    providers: [AccountResolver],
  }).compile();
  try {
    await module.init();
    const schema = module.get(GraphQLSchemaHost).schema;
    const result = await graphql({ schema, source: "{ member { label } }" });
    expect(result).toEqual({ data: { member: { label: "public" } } });
    expect(calls).toEqual(["global", "model", "handler", "resolve"]);
    expect(
      (await graphql({ schema, source: "{ member { token } }" })).errors?.[0]
        ?.message,
    ).toContain('Cannot query field "token"');
  } finally {
    await module.close();
  }
});

it("binds filtered subscriptions on the prefixed GraphQL endpoint", async () => {
  @Resolver()
  class CounterResolver {
    @Query(() => Int)
    count() {
      return 0;
    }

    @Subscription(() => Int, {
      filter: (value: number) => value > 1,
      resolve: (value: number) => value * 2,
    })
    async *updated() {
      yield 1;
      yield 2;
    }
  }

  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        subscriptions: { "graphql-ws": true },
      }),
    ],
    providers: [CounterResolver],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  app.setGlobalPrefix("api");
  await app.listen(0, "127.0.0.1");
  const client = createClient({
    url: (await app.getUrl()).replace("http:", "ws:") + "/api/graphql",
    retryAttempts: 0,
  });
  try {
    const events = client.iterate({ query: "subscription { updated }" });
    expect((await events.next()).value).toEqual({ data: { updated: 4 } });
    expect((await events.next()).done).toBe(true);
  } finally {
    await client.dispose();
    await app.close();
  }
});
