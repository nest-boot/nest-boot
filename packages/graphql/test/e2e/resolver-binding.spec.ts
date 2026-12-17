import { Test } from "@nestjs/testing";
import { graphql } from "graphql/index.js";

import {
  Field,
  type FieldMiddleware,
  GraphQLModule,
  GraphQLSchemaHost,
  HideField,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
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
