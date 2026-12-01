import {
  Args,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  ID,
  Resolver,
} from "@nestjs/graphql";
import { Test } from "@nestjs/testing";
import {
  GraphQLInputObjectType,
  GraphQLInterfaceType,
  GraphQLObjectType,
} from "graphql";

import { Field, Mutation, Query } from "./complexity.decorators.js";
import {
  ArgsType,
  InputType,
  InterfaceType,
  ObjectType,
} from "./type.decorators.js";

describe("type decorators", () => {
  it("bridges ObjectType, InputType, InterfaceType, and ArgsType inheritance across unregistered mixins", async () => {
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

    @ObjectType({ isAbstract: true })
    abstract class AppBaseEntity {
      @Field(() => ID)
      id!: string;

      @Field(() => Date)
      createdAt!: Date;
    }

    @ObjectType()
    class BridgedIssue extends mixinPlain(
      mixinAudit(mixinPlain(AppBaseEntity)),
    ) {
      @Field(() => String)
      title!: string;
    }

    @InputType({ isAbstract: true })
    abstract class BaseIssueInput {
      @Field(() => String)
      title!: string;
    }

    const mixinDescriptionInput = <
      TBase extends abstract new (...args: any[]) => object,
    >(
      base: TBase,
    ) => {
      abstract class DescriptionInputMixin extends base {
        @Field(() => String, { nullable: true })
        description?: string;
      }
      return DescriptionInputMixin;
    };

    @InputType()
    class BridgedIssueInput extends mixinPlain(
      mixinDescriptionInput(mixinPlain(BaseIssueInput)),
    ) {
      @Field(() => ID, { nullable: true })
      assigneeId?: string;
    }

    @InterfaceType({ isAbstract: true })
    abstract class BaseNodeInterface {
      @Field(() => ID)
      id!: string;
    }

    @InterfaceType()
    abstract class BridgedNodeInterface extends mixinPlain(
      mixinAudit(mixinPlain(BaseNodeInterface)),
    ) {
      @Field(() => String)
      name!: string;
    }

    @ArgsType()
    abstract class BaseSearchArgs {
      @Field(() => String, { nullable: true })
      query?: string;
    }

    const mixinArchivedFilter = <
      TBase extends abstract new (...args: any[]) => object,
    >(
      base: TBase,
    ) => {
      abstract class ArchivedFilterMixin extends base {
        @Field(() => Boolean, { defaultValue: false })
        includeArchived = false;
      }
      return ArchivedFilterMixin;
    };

    @ArgsType()
    class BridgedIssueArgs extends mixinPlain(
      mixinArchivedFilter(mixinPlain(BaseSearchArgs)),
    ) {
      @Field(() => ID, { nullable: true })
      projectId?: string;
    }

    @Resolver(() => BridgedIssue)
    class BridgedIssueResolver {
      @Query(() => BridgedIssue)
      bridgedIssue(@Args() _args: BridgedIssueArgs): BridgedIssue {
        return new BridgedIssue();
      }

      @Query(() => BridgedNodeInterface, { nullable: true })
      bridgedNode(): BridgedNodeInterface | null {
        return null;
      }

      @Mutation(() => BridgedIssue)
      createBridgedIssue(
        @Args("input") _input: BridgedIssueInput,
      ): BridgedIssue {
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

    const inputType = schema.getType(
      "BridgedIssueInput",
    ) as GraphQLInputObjectType;
    expect(inputType).toBeInstanceOf(GraphQLInputObjectType);
    expect(Object.keys(inputType.getFields()).sort()).toEqual([
      "assigneeId",
      "description",
      "title",
    ]);

    const interfaceType = schema.getType(
      "BridgedNodeInterface",
    ) as GraphQLInterfaceType;
    expect(interfaceType).toBeInstanceOf(GraphQLInterfaceType);
    expect(Object.keys(interfaceType.getFields()).sort()).toEqual([
      "id",
      "lastModifiedAt",
      "name",
    ]);

    const queryType = schema.getQueryType();
    const bridgedIssueArgs = queryType
      ?.getFields()
      .bridgedIssue.args.map((arg) => arg.name)
      .sort();
    expect(bridgedIssueArgs).toEqual(["includeArchived", "projectId", "query"]);

    const leakedBridges = Object.keys(schema.getTypeMap()).filter((name) =>
      name.startsWith("__AbstractTypeBridge_"),
    );
    expect(leakedBridges).toEqual([]);

    await moduleRef.close();
  });
});
