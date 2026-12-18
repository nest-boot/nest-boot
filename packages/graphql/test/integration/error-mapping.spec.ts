import {
  GraphQLModule,
  GraphQLSchemaHost,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { Catch, NotFoundException, UseFilters } from "@nestjs/common";
import { APP_FILTER, ApplicationConfig } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { graphql, GraphQLError } from "graphql";

class DomainError extends Error {}

@Catch(DomainError)
class DomainFilter {
  catch() {
    return new GraphQLError("Domain failure", {
      extensions: { code: "DOMAIN" },
    });
  }
}

@Catch(DomainError)
class LocalFilter {
  catch() {
    return "recovered";
  }
}

@Resolver()
class FailureResolver {
  @Query(() => String, { nullable: true })
  missing(): string {
    throw new NotFoundException("Missing", { errorCode: "ITEM_MISSING" });
  }

  @Query(() => String, { nullable: true })
  async failed(): Promise<string> {
    throw new Error("private details");
  }

  @Query(() => String, { nullable: true })
  domain(): string {
    throw new DomainError();
  }

  @UseFilters(LocalFilter)
  @Query(() => String)
  local(): string {
    throw new DomainError();
  }
}

it("maps unhandled errors in the executable schema after application filters run", async () => {
  const module = await Test.createTestingModule({
    imports: [GraphQLModule.forRoot({ autoSchemaFile: true, debug: false })],
    providers: [
      FailureResolver,
      { provide: APP_FILTER, useClass: DomainFilter },
    ],
  }).compile();
  try {
    await module.init();
    expect(module.get(ApplicationConfig).getGlobalFilters()).toEqual([
      expect.any(DomainFilter),
    ]);
    const result = await graphql({
      schema: module.get(GraphQLSchemaHost).schema,
      source: "{ missing failed domain local }",
      contextValue: {},
    });
    expect(result.data).toEqual({
      missing: null,
      failed: null,
      domain: null,
      local: "recovered",
    });
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: ["missing"],
          message: "Missing",
          extensions: { code: "ITEM_MISSING" },
        }),
        expect.objectContaining({
          path: ["failed"],
          message: "Internal server error",
          extensions: { code: "INTERNAL_SERVER_ERROR" },
        }),
        expect.objectContaining({
          path: ["domain"],
          message: "Domain failure",
          extensions: { code: "DOMAIN" },
        }),
      ]),
    );
  } finally {
    await module.close();
  }
});
