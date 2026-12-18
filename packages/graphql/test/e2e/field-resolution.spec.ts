import {
  Field,
  GraphQLModule,
  GraphQLSchemaHost,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
  Subscription,
} from "@nest-boot/graphql";
import { NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { defaultFieldResolver, graphql } from "graphql";

@ObjectType()
class RecordView {
  @Field(() => String)
  label = "original";

  @Field(() => String, { nullable: true })
  get missing(): string | null {
    throw new NotFoundException("Missing", { errorCode: "ITEM_GONE" });
  }

  @Field(() => String, { name: "renamed", nullable: true })
  get alias(): string | null {
    return this.missing;
  }

  @Field(() => String, { nullable: true })
  get failure(): Promise<string | null> {
    return Promise.reject(new Error("private getter"));
  }
}

@Resolver(() => RecordView)
class Records {
  @Query(() => RecordView)
  record() {
    return new RecordView();
  }

  @ResolveField(() => String)
  explicit() {
    return "explicit";
  }
}

@Resolver()
class Changes {
  @Subscription(() => RecordView)
  async *changed() {
    yield { changed: new RecordView() };
  }
}

it.each([false, true])(
  "preserves field precedence and error mapping (subscriptions=%s)",
  async (subscriptions) => {
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          debug: false,
          includeStacktraceInErrorResponses: false,
          fieldResolver(source, args, context, info) {
            return info.fieldName === "label" || info.fieldName === "explicit"
              ? "fallback"
              : defaultFieldResolver(source, args, context, info);
          },
        }),
      ],
      providers: subscriptions ? [Records, Changes] : [Records],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    try {
      await app.listen(0, "127.0.0.1");
      const schema = app.get(GraphQLSchemaHost).schema;
      const fields = "{ label explicit missing renamed failure }";
      const query = "{ record " + fields + " }";
      const expected = {
        data: {
          record: {
            label: "fallback",
            explicit: "explicit",
            missing: null,
            renamed: null,
            failure: null,
          },
        },
        errors: expect.arrayContaining([
          ...["missing", "renamed"].map((name) =>
            expect.objectContaining({
              path: ["record", name],
              extensions: expect.objectContaining({ code: "ITEM_GONE" }),
            }),
          ),
          expect.objectContaining({
            path: ["record", "failure"],
            message: "Internal server error",
          }),
        ]),
      };
      expect
        .soft(await graphql({ schema, source: query }))
        .toMatchObject(expected);
      const url = (await app.getUrl()) + "/graphql";
      const run = async (operation: string, accept: string) =>
        await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json", accept },
          body: JSON.stringify({ query: operation }),
        });
      const http = await run(query, "application/json");
      expect.soft(await http.json()).toMatchObject(expected);
      if (subscriptions) {
        const sse = await run(
          "subscription { record: changed " + fields + " }",
          "text/event-stream",
        );
        const line = (await sse.text())
          .split("\n")
          .find((row) => row.startsWith("data: {"));
        assert(line);
        expect(JSON.parse(line.slice(6))).toMatchObject(expected);
      }
    } finally {
      await app.close();
    }
  },
);
