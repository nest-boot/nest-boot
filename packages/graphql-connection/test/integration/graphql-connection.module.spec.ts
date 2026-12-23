import {
  GraphQLModule,
  GraphQLSchemaHost,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { graphql } from "graphql";

import {
  Count,
  GraphQLConnectionModule,
  OrderDirection,
} from "../../src/index.js";

@Resolver()
class IssueResolver {
  @Query(() => Count)
  issueCount() {
    return Count.from(1);
  }
}

@Resolver()
class ProjectResolver {
  @Query(() => OrderDirection)
  projectOrder() {
    return OrderDirection.ASC;
  }
}

@Module({ imports: [GraphQLConnectionModule], providers: [IssueResolver] })
class IssueModule {}

@Module({ imports: [GraphQLConnectionModule], providers: [ProjectResolver] })
class ProjectModule {}

it("shares connection enums across feature modules without root registration", async () => {
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      IssueModule,
      ProjectModule,
    ],
  }).compile();
  try {
    await module.init();
    const result = await graphql({
      schema: module.get(GraphQLSchemaHost).schema,
      source: "{ issueCount { precision } projectOrder }",
    });
    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      issueCount: { precision: "EXACT" },
      projectOrder: "ASC",
    });
  } finally {
    await module.close();
  }
});
