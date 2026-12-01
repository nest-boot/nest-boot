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

import { ArgsType } from "../../src/decorators/args-type.decorator.js";
import { Field } from "../../src/decorators/field.decorator.js";
import { InputType } from "../../src/decorators/input-type.decorator.js";
import { InterfaceType } from "../../src/decorators/interface-type.decorator.js";
import { Mutation } from "../../src/decorators/mutation.decorator.js";
import { ObjectType } from "../../src/decorators/object-type.decorator.js";
import { Query } from "../../src/decorators/query.decorator.js";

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

  it("does not re-register already-declared concrete InputType ancestors", async () => {
    @InputType()
    class ConcreteBaseInput {
      @Field(() => String)
      title!: string;
    }

    @InputType()
    class ConcreteChildInput extends ConcreteBaseInput {
      @Field(() => String, { nullable: true })
      subtitle?: string;
    }

    @Resolver()
    class ConcreteInputResolver {
      @Query(() => Boolean)
      ping(): boolean {
        return true;
      }

      @Mutation(() => Boolean)
      submitBase(@Args("input") _input: ConcreteBaseInput): boolean {
        return true;
      }

      @Mutation(() => Boolean)
      submitChild(@Args("input") _input: ConcreteChildInput): boolean {
        return true;
      }
    }

    const moduleRef = await Test.createTestingModule({
      imports: [GraphQLSchemaBuilderModule],
    }).compile();

    const factory = moduleRef.get(GraphQLSchemaFactory);
    const schema = await factory.create([ConcreteInputResolver]);

    const baseType = schema.getType(
      "ConcreteBaseInput",
    ) as GraphQLInputObjectType;
    const childType = schema.getType(
      "ConcreteChildInput",
    ) as GraphQLInputObjectType;
    expect(baseType).toBeInstanceOf(GraphQLInputObjectType);
    expect(childType).toBeInstanceOf(GraphQLInputObjectType);
    expect(Object.keys(baseType.getFields()).sort()).toEqual(["title"]);
    expect(Object.keys(childType.getFields()).sort()).toEqual([
      "subtitle",
      "title",
    ]);

    await moduleRef.close();
  });

  it("does not bridge output-only ObjectType fields into InputType subclasses", async () => {
    @ObjectType()
    class OutputNestedProfile {
      @Field(() => String)
      bio!: string;
    }

    @ObjectType()
    class OutputUserEntity {
      @Field(() => OutputNestedProfile)
      profile!: OutputNestedProfile;
    }

    const mixinPlain = <TBase extends abstract new (...args: any[]) => object>(
      base: TBase,
    ) => {
      abstract class PlainMixin extends base {}
      return PlainMixin;
    };

    @InputType()
    class UpdateUserNameInput extends mixinPlain(OutputUserEntity) {
      @Field(() => String)
      name!: string;
    }

    @Resolver()
    class UserInputResolver {
      @Query(() => OutputUserEntity, { nullable: true })
      user(): OutputUserEntity | null {
        return null;
      }

      @Mutation(() => Boolean)
      updateUserName(@Args("input") _input: UpdateUserNameInput): boolean {
        return true;
      }
    }

    const moduleRef = await Test.createTestingModule({
      imports: [GraphQLSchemaBuilderModule],
    }).compile();

    const factory = moduleRef.get(GraphQLSchemaFactory);
    const schema = await factory.create([UserInputResolver]);

    const inputType = schema.getType(
      "UpdateUserNameInput",
    ) as GraphQLInputObjectType;
    expect(inputType).toBeInstanceOf(GraphQLInputObjectType);
    expect(Object.keys(inputType.getFields())).toEqual(["name"]);

    await moduleRef.close();
  });

  it("preserves shared mixin fields on InterfaceType regardless of ObjectType declaration order", async () => {
    abstract class SharedTimestampMixin {
      @Field(() => Date)
      createdAt!: Date;
    }

    // Declare ObjectType BEFORE InterfaceType using the exact same mixin class.
    @ObjectType()
    class SharedObjectFirst extends SharedTimestampMixin {
      @Field(() => ID)
      id!: string;
    }

    @InterfaceType()
    abstract class SharedInterfaceSecond extends SharedTimestampMixin {
      @Field(() => ID)
      id!: string;
    }

    @Resolver()
    class SharedMixinOrderResolver {
      @Query(() => SharedObjectFirst, { nullable: true })
      sharedObject(): SharedObjectFirst | null {
        return null;
      }

      @Query(() => SharedInterfaceSecond, { nullable: true })
      sharedInterface(): SharedInterfaceSecond | null {
        return null;
      }
    }

    const moduleRef = await Test.createTestingModule({
      imports: [GraphQLSchemaBuilderModule],
    }).compile();

    const factory = moduleRef.get(GraphQLSchemaFactory);
    const schema = await factory.create([SharedMixinOrderResolver]);

    const objectType = schema.getType("SharedObjectFirst") as GraphQLObjectType;
    const interfaceType = schema.getType(
      "SharedInterfaceSecond",
    ) as GraphQLInterfaceType;
    expect(Object.keys(objectType.getFields()).sort()).toEqual([
      "createdAt",
      "id",
    ]);
    expect(Object.keys(interfaceType.getFields()).sort()).toEqual([
      "createdAt",
      "id",
    ]);

    await moduleRef.close();
  });
});
