import {
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  ID,
  Resolver,
} from "@nestjs/graphql";
import { Test } from "@nestjs/testing";
import { GraphQLObjectType } from "graphql";

import { Field, Query } from "./complexity.decorators.js";
import { ObjectType } from "./object-type.decorator.js";

describe("ObjectType", () => {
  it("inherits fields from abstract ancestors and mixins across unregistered intermediate classes", async () => {
    @ObjectType({ isAbstract: true })
    abstract class AppBaseEntity {
      @Field(() => ID)
      id!: string;

      @Field(() => Date)
      createdAt!: Date;
    }

    const mixinPlain = <TBase extends abstract new (...args: any[]) => object>(
      base: TBase,
    ) => {
      abstract class PlainMixin extends base {
        internalFlag = true;
      }
      return PlainMixin;
    };

    const mixinAudit = <TBase extends abstract new (...args: any[]) => object>(
      base: TBase,
    ) => {
      abstract class AuditMixin extends base {
        @Field(() => Date, { nullable: true })
        lastModifiedAt: Date | null = null;
      }
      return AuditMixin;
    };

    @ObjectType()
    class BridgedIssue extends mixinPlain(
      mixinAudit(mixinPlain(AppBaseEntity)),
    ) {
      @Field(() => String)
      title!: string;
    }

    @Resolver(() => BridgedIssue)
    class BridgedIssueResolver {
      @Query(() => BridgedIssue)
      bridgedIssue(): BridgedIssue {
        return new BridgedIssue();
      }
    }

    const moduleRef = await Test.createTestingModule({
      imports: [GraphQLSchemaBuilderModule],
    }).compile();

    const factory = moduleRef.get(GraphQLSchemaFactory);
    const schema = await factory.create([BridgedIssueResolver]);

    const issueType = schema.getType("BridgedIssue") as GraphQLObjectType;
    expect(issueType).toBeInstanceOf(GraphQLObjectType);
    expect(Object.keys(issueType.getFields()).sort()).toEqual([
      "createdAt",
      "id",
      "lastModifiedAt",
      "title",
    ]);

    const leakedBridges = Object.keys(schema.getTypeMap()).filter((name) =>
      name.startsWith("__AbstractObjectTypeBridge_"),
    );
    expect(leakedBridges).toEqual([]);

    await moduleRef.close();
  });
});
