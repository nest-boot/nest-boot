import {
  Args,
  Field as NestField,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  ID,
  PickType,
  ResolveField,
  Resolver,
  TypeMetadataStorage,
} from "@nestjs/graphql";
import { Test, type TestingModule } from "@nestjs/testing";
import {
  GraphQLInputObjectType,
  GraphQLInterfaceType,
  GraphQLObjectType,
} from "graphql";

import { Field } from "../../src/decorators/field.decorator.js";
import { Mutation } from "../../src/decorators/mutation.decorator.js";
import { Query } from "../../src/decorators/query.decorator.js";
import {
  ArgsType,
  InputType,
  InterfaceType,
  ObjectType,
} from "../../src/index.js";

describe("type decorators", () => {
  let moduleRef: TestingModule;
  let factory: GraphQLSchemaFactory;
  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [GraphQLSchemaBuilderModule],
    }).compile();
    factory = moduleRef.get(GraphQLSchemaFactory);
  });
  afterEach(async () => {
    await moduleRef.close();
  });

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
    const schema = await factory.create([UserInputResolver]);

    const inputType = schema.getType(
      "UpdateUserNameInput",
    ) as GraphQLInputObjectType;
    expect(inputType).toBeInstanceOf(GraphQLInputObjectType);
    expect(Object.keys(inputType.getFields())).toEqual(["name"]);
  });

  it.each(["object-first", "interface-first"])(
    "inherits only the compatible fields and interfaces when declared %s",
    async (order) => {
      @InterfaceType()
      abstract class RootInterface {
        @Field(() => String) base!: string;
      }
      @ObjectType({ isAbstract: true, implements: () => [RootInterface] })
      abstract class RootObject {
        @Field(() => String) base!: string;
      }
      abstract class SharedMixin extends RootObject {
        @NestField(() => String) shared!: string;
      }
      class ObjectLeaf extends SharedMixin {}
      abstract class InterfaceLeaf extends SharedMixin {}
      if (order === "object-first") {
        ObjectType()(ObjectLeaf);
        InterfaceType()(InterfaceLeaf);
      } else {
        InterfaceType()(InterfaceLeaf);
        ObjectType()(ObjectLeaf);
      }
      @Resolver()
      class OrderResolver {
        @Query(() => ObjectLeaf) obj(): ObjectLeaf {
          return new ObjectLeaf();
        }
        @Query(() => InterfaceLeaf, { nullable: true }) iface(): null {
          return null;
        }
      }
      const schema = await factory.create([OrderResolver]);
      const object = schema.getType("ObjectLeaf") as GraphQLObjectType;
      const iface = schema.getType("InterfaceLeaf") as GraphQLInterfaceType;
      expect(Object.keys(object.getFields()).sort()).toEqual([
        "base",
        "shared",
      ]);
      expect(object.getInterfaces().map((type) => type.name)).toEqual([
        "RootInterface",
      ]);
      expect(Object.keys(iface.getFields())).toEqual(["shared"]);
    },
  );

  it("reads native and plugin fields from mixins, and defaults from each concrete constructor", async () => {
    class OptionsMixin {
      @NestField(() => String) value: string;
      pluginField?: string;
      static _GRAPHQL_METADATA_FACTORY() {
        return { pluginField: { type: () => String, nullable: true } };
      }
      constructor(options: { value: string }) {
        this.value = options.value;
      }
    }
    @InputType()
    class ConfigInput extends OptionsMixin {
      constructor() {
        super({ value: "input" });
      }
    }
    @ArgsType()
    class ConfigArgs extends OptionsMixin {
      constructor() {
        super({ value: "args" });
      }
    }
    @Resolver()
    class ConfigResolver {
      @Query(() => String) configured(
        @Args("input") _input: ConfigInput,
        @Args() _args: ConfigArgs,
      ): string {
        return "";
      }
    }
    for (let build = 0; build < 2; build++) {
      const schema = await factory.create([ConfigResolver]);
      expect(
        TypeMetadataStorage.getInputTypeMetadataByTarget(OptionsMixin),
      ).toBeUndefined();
      expect(
        TypeMetadataStorage.getArgumentsMetadataByTarget(OptionsMixin),
      ).toBeUndefined();
      const fields = (
        schema.getType("ConfigInput") as GraphQLInputObjectType
      ).getFields();
      expect(Object.keys(fields).sort()).toEqual(["pluginField", "value"]);
      expect(fields.value.defaultValue).toBe("input");
      const args = schema.getQueryType()?.getFields().configured.args ?? [];
      expect(args.map((arg) => arg.name).sort()).toEqual([
        "input",
        "pluginField",
        "value",
      ]);
      expect(args.find((arg) => arg.name === "value")?.defaultValue).toBe(
        "args",
      );
    }
  });

  it("keeps args fields inside their type boundary and respects later explicit registrations", async () => {
    class SharedArgs {
      @Field(() => String) shared!: string;
    }
    @ArgsType()
    class AllowedArgs extends SharedArgs {}
    @ObjectType()
    class ObjectBoundary extends SharedArgs {}
    @ArgsType()
    class IsolatedArgs extends ObjectBoundary {
      @Field(() => String) own!: string;
    }

    class LateObject {
      @Field(() => String) name!: string;
    }
    class EarlyArgs extends LateObject {}
    ArgsType()(EarlyArgs);
    ObjectType()(LateObject);
    @InterfaceType()
    abstract class LateInterface extends LateObject {
      @Field(() => String) only!: string;
    }

    @Resolver()
    class BoundaryResolver {
      @Query(() => LateObject) allowed(@Args() _args: AllowedArgs): LateObject {
        return new LateObject();
      }
      @Query(() => LateInterface, { nullable: true }) isolated(
        @Args() _args: IsolatedArgs,
      ): null {
        return null;
      }
    }
    const schema = await factory.create([BoundaryResolver]);
    const queries = schema.getQueryType()?.getFields();
    expect(queries?.allowed.args.map((arg) => arg.name)).toEqual(["shared"]);
    expect(queries?.isolated.args.map((arg) => arg.name)).toEqual(["own"]);
    expect(schema.getType("LateObject")).toBeInstanceOf(GraphQLObjectType);
    expect(
      Object.keys(
        (schema.getType("LateInterface") as GraphQLInterfaceType).getFields(),
      ),
    ).toEqual(["only"]);
  });

  it.each(["object-last", "input-last"])(
    "inherits from a dual-registered base with %s",
    async (order) => {
      class Both {
        @NestField(() => String, { nullable: true }) base?: string;
      }
      if (order === "object-last") {
        InputType("DualInput", { isOneOf: true })(Both);
        ObjectType("DualObject")(Both);
      } else {
        ObjectType("DualObject")(Both);
        InputType("DualInput", { isOneOf: true })(Both);
      }
      class Gap extends Both {}
      @InputType()
      class DualInputLeaf extends Gap {}
      @ObjectType()
      class DualObjectLeaf extends Gap {}
      @Resolver()
      class DualResolver {
        @Query(() => DualObjectLeaf) dual(
          @Args("input") _input: DualInputLeaf,
        ): DualObjectLeaf {
          return new DualObjectLeaf();
        }
      }
      const schema = await factory.create([DualResolver]);
      const input = schema.getType("DualInputLeaf") as GraphQLInputObjectType;
      expect(input.isOneOf).toBe(true);
      expect(Object.keys(input.getFields())).toEqual(["base"]);
      expect(
        Object.keys(
          (schema.getType("DualObjectLeaf") as GraphQLObjectType).getFields(),
        ),
      ).toEqual(["base"]);
    },
  );
  it("uses only ancestors visible to the current schema", async () => {
    class CatalogModule {}
    class ReportingModule {}
    @ObjectType({ registerIn: ReportingModule })
    class ReportRow {
      @NestField(() => String) reportKey!: string;
    }
    @InputType({ registerIn: () => ReportingModule })
    class ReportFilter {
      @NestField(() => String) reportKey!: string;
    }
    class RowMixin extends ReportRow {
      @NestField(() => String) label!: string;
    }
    class FilterMixin extends ReportFilter {}
    @ObjectType()
    class CatalogRow extends RowMixin {}
    @InputType()
    class CatalogFilter extends FilterMixin {
      @NestField(() => String) label!: string;
    }
    @Resolver()
    class CatalogResolver {
      @Query(() => CatalogRow) catalog(
        @Args("filter") _filter: CatalogFilter,
      ): CatalogRow {
        return new CatalogRow();
      }
    }
    for (const modules of [
      [CatalogModule],
      [CatalogModule, ReportingModule],
      [CatalogModule],
    ]) {
      const options = { includeModules: modules, orphanedTypes: [] };
      const schema = await factory.create([CatalogResolver], options);
      const expected = modules.includes(ReportingModule)
        ? ["label", "reportKey"]
        : ["label"];
      const row = schema.getType("CatalogRow") as GraphQLObjectType;
      const filter = schema.getType("CatalogFilter") as GraphQLInputObjectType;
      expect(Object.keys(row.getFields()).sort()).toEqual(expected);
      expect(Object.keys(filter.getFields()).sort()).toEqual(expected);
    }
  });

  it("preserves list depth and item nullability on the first and subsequent schema builds", async () => {
    class Lists {
      @NestField(() => [String], { nullable: "items" }) values!: (
        | string
        | null
      )[];
      @NestField(() => [[String]]) matrix!: string[][];
    }
    @ObjectType()
    class ListResult extends Lists {}
    @InputType()
    class ListInput extends Lists {}
    @ArgsType()
    class ListArgs extends Lists {}
    @Resolver()
    class ListResolver {
      @Query(() => ListResult) lists(
        @Args("input") _input: ListInput,
        @Args() _args: ListArgs,
      ): ListResult {
        return new ListResult();
      }
    }
    for (let i = 0; i < 2; i++) {
      const schema = await factory.create([ListResolver]);
      for (const name of ["ListResult", "ListInput"]) {
        const fields = (
          schema.getType(name) as GraphQLObjectType | GraphQLInputObjectType
        ).getFields();
        expect(String(fields.values.type)).toBe("[String]!");
        expect(String(fields.matrix.type)).toBe("[[String!]!]!");
      }
      const args = schema.getQueryType()?.getFields().lists.args;
      expect(String(args?.find((arg) => arg.name === "matrix")?.type)).toBe(
        "[[String!]!]!",
      );
    }
  });

  it("lets native mapped types select the input registration of a dual-decorated class", async () => {
    @InputType()
    class SourceInput {
      @NestField(() => String) inputOnly!: string;
    }
    class Gap extends SourceInput {}
    @ObjectType("MappedObject")
    @InputType("MappedInput")
    class MappedSource extends Gap {
      @NestField(() => String) shared!: string;
    }
    @InputType()
    class PickedInput extends PickType(
      MappedSource,
      ["inputOnly", "shared"],
      InputType,
    ) {}
    @Resolver()
    class PickResolver {
      @Query(() => String) pick(@Args("input") _input: PickedInput): string {
        return "";
      }
    }
    const schema = await factory.create([PickResolver]);
    const input = schema.getType("PickedInput") as GraphQLInputObjectType;
    expect(Object.keys(input.getFields()).sort()).toEqual([
      "inputOnly",
      "shared",
    ]);
  });

  it("compiles field resolvers with mixin declarations and preserves native parent overrides", async () => {
    class LabelMixin {
      @NestField(() => String, { description: "Declared label" })
      label!: string;
    }
    @ObjectType()
    class LabeledParent extends LabelMixin {
      @NestField(() => String, { nullable: true }) base?: string;
    }
    @ObjectType()
    class LabeledLeaf extends LabeledParent {}
    @Resolver(() => LabeledParent)
    class ParentResolver {
      @ResolveField(() => String, {
        nullable: false,
        description: "Resolved on parent",
      })
      base(): string {
        return "";
      }
    }
    @Resolver(() => LabeledLeaf)
    class LeafResolver {
      @Query(() => LabeledLeaf) labeled(): LabeledLeaf {
        return new LabeledLeaf();
      }
      @ResolveField("label") async label(): Promise<string> {
        return await Promise.resolve("ok");
      }
    }
    const schema = await factory.create([ParentResolver, LeafResolver]);
    const fields = (
      schema.getType("LabeledLeaf") as GraphQLObjectType
    ).getFields();
    expect(String(fields.base.type)).toBe("String!");
    expect(fields.base.description).toBe("Resolved on parent");
    expect(String(fields.label.type)).toBe("String!");
    expect(fields.label.description).toBe("Declared label");
  });

  it("keeps inferred input defaults local to each generated definition", async () => {
    @InputType()
    class DefaultParent {
      @NestField(() => String) value = "parent";
    }
    class DefaultGap extends DefaultParent {}
    @InputType()
    class DefaultChild extends DefaultGap {
      @NestField(() => String)
      override value = "child";
    }
    @Resolver()
    class DefaultResolver {
      @Query(() => String) defaults(
        @Args("input") _input: DefaultChild,
      ): string {
        return "";
      }
    }
    for (let i = 0; i < 2; i++) {
      const schema = await factory.create([DefaultResolver], {
        orphanedTypes: [DefaultParent],
      });
      const parent = schema.getType("DefaultParent") as GraphQLInputObjectType;
      const child = schema.getType("DefaultChild") as GraphQLInputObjectType;
      expect(parent.getFields().value.defaultValue).toBe("parent");
      expect(child.getFields().value.defaultValue).toBe("child");
    }
  });

  it("adds mixin arguments only for the compatible portion of each args chain", async () => {
    class ArgsMixin {
      @NestField(() => String) mixed!: string;
    }
    @ArgsType()
    class FirstArgs extends ArgsMixin {
      @NestField(() => String) base!: string;
    }
    @ObjectType()
    class Boundary extends FirstArgs {}
    @ArgsType()
    class LastArgs extends Boundary {
      @NestField(() => String) own!: string;
    }
    @ArgsType()
    class PickedArgs extends PickType(LastArgs, ["mixed", "own"], ArgsType) {}
    @Resolver()
    class ChainResolver {
      @Query(() => String) picked(@Args() _args: PickedArgs): string {
        return "";
      }
      @Query(() => String) first(@Args() _args: FirstArgs): string {
        return "";
      }
      @Query(() => String) last(@Args() _args: LastArgs): string {
        return "";
      }
    }
    const schema = await factory.create([ChainResolver]);
    const queries = schema.getQueryType()?.getFields();
    expect(queries?.picked.args.map((arg) => arg.name)).toEqual(["own"]);
    expect(queries?.first.args.map((arg) => arg.name).sort()).toEqual([
      "base",
      "mixed",
    ]);
    expect(queries?.last.args.map((arg) => arg.name).sort()).toEqual([
      "base",
      "own",
    ]);
  });
});
