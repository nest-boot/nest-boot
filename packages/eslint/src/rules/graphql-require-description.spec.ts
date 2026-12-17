import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./graphql-require-description.js";

const ruleTester = new RuleTester();

ruleTester.run("graphql-require-description", rule, {
  valid: [
    /* typescript */ `
      import { createDynamicEnumType } from "@nest-boot/graphql";

      const Owner = createDynamicEnumType({
        name: "Owner",
        description: "Registered resource owners.",
      });
    `,
    /* typescript */ `
      import {
        Args,
        ArgsType,
        createUnionType,
        Field,
        ID,
        InputType,
        InterfaceType,
        Mutation,
        ObjectType,
        Query,
        GraphQLModule, type GraphQLEnumOptions,
        ResolveField,
        Resolver,
        Scalar,
        Subscription,
      } from "@nest-boot/graphql";
      import { GraphQLScalarType } from "graphql";

      enum Status {
        ACTIVE = "active",
        ARCHIVED = "archived",
      }

      const status = {type:Status,
        name: "Status",
        description: "Lifecycle status.",
        valuesMap: {
          ACTIVE: { description: "Active state." },
          ARCHIVED: { description: "Archived state." },
        },
      } satisfies GraphQLEnumOptions;
      GraphQLModule.forFeature({enums:[status]});

      @InterfaceType({ description: "Common node interface." })
      abstract class Node {
        @Field(() => ID, { description: "Node identifier." })
        id!: string;
      }

      @ObjectType({ isAbstract: true })
      abstract class AbstractBase {
        @Field(() => Date, { description: "Creation timestamp." })
        createdAt!: Date;
      }

      @ObjectType("Issue", { description: "Tracked issue." })
      class Issue extends AbstractBase {
        @Field({ description: "Issue title." })
        title!: string;
      }

      @InputType({ description: "Create issue payload." })
      class CreateIssueInput {
        @Field(() => String, { description: \`Title for \${"issue"}.\` })
        title!: string;
      }

      @ArgsType()
      class IssueArgs {
        @Field(() => ID, { description: "Issue ID." })
        id!: string;
      }

      const SearchUnion = createUnionType({
        name: "SearchUnion",
        types: () => [Issue] as const,
        description: "Union of searchable entities.",
      });

      @Scalar("CustomDate")
      class CustomDateScalar {
        description = "ISO-8601 date scalar.";
      }

      @Scalar("GetterScalar")
      class GetterScalar {
        get description(): string {
          return "Scalar with getter description.";
        }
      }

      const FilterScalar = new GraphQLScalarType({
        name: "IssueFilter",
        description: "MongoDB-style filter scalar.",
      });

      @Resolver(() => Issue)
      class IssueResolver {
        @Query(() => Issue, { description: "Fetches an issue." })
        issue(
          @Args() args: IssueArgs,
          @Args({ type: () => IssueArgs }) typedArgs: IssueArgs,
          @Args(ValidationPipe) pipedArgs: IssueArgs,
        ) {
          return { args, typedArgs, pipedArgs, SearchUnion, FilterScalar };
        }

        @Mutation(() => Issue, { description: "Creates an issue." })
        createIssue(
          @Args("input", {
            type: () => CreateIssueInput,
            description: "Creation payload.",
          })
          input: CreateIssueInput,
          @Args({
            name: "dryRun",
            type: () => Boolean,
            description: "Validate without persisting.",
          })
          dryRun: boolean,
        ) {
          return { input, dryRun };
        }

        @Subscription(() => Issue, { description: "Streams updated issues." })
        issueUpdated() {
          return null;
        }

        @ResolveField(() => Status, { description: "Resolved issue status." })
        status() {
          return Status.ACTIVE;
        }

        @ResolveField("label", () => String, { description: "Display label." })
        resolveLabel() {
          return "";
        }

        @ResolveField({ description: "Implicitly typed resolved field." })
        implicitField() {
          return "";
        }
      }
    `,
    // Non-GraphQL decorators with overlapping names (e.g. @nestjs/common @Query) are ignored
    /* typescript */ `
      import { Controller, Get, Query } from "@nestjs/common";

      @Controller("issues")
      class IssueController {
        @Get()
        list(@Query("page") page: string) {
          return page;
        }
      }
    `,
    // Dynamic enum & mutated valuesMap object built in a loop
    /* typescript */ `
      import { GraphQLModule } from "@nest-boot/graphql";

      function registerDynamic(names: string[]) {
        const dynamicEnum: Record<string, string> = {};
        const valuesMap: Record<string, { description: string }> = {};
        for (const name of names) {
          dynamicEnum[name] = name;
          valuesMap[name] = { description: \`Entry for \${name}.\` };
        }
        GraphQLModule.forFeature({enums:[{type:dynamicEnum,
          name: "DynamicEnum",
          description: "Dynamically generated enum.",
          valuesMap,
        }]});
      }
    `,
  ],
  invalid: [
    {
      code: /* typescript */ `
        import { createDynamicEnumType as createEnum } from "@nest-boot/graphql";

        createEnum({ name: "Missing" });
        createEnum({ name: "Empty", description: "  " });
      `,
      errors: [
        {
          messageId: "missingDescription",
          data: { target: "createDynamicEnumType" },
        },
        {
          messageId: "emptyDescription",
          data: { target: "createDynamicEnumType" },
        },
      ],
    },
    {
      code: /* typescript */ `
        import { Field, InputType, InterfaceType, ObjectType } from "@nest-boot/graphql";

        @ObjectType()
        class User {
          @Field(() => String)
          name!: string;
        }

        @ObjectType("NamedUser")
        class NamedUser {}

        @InterfaceType({})
        abstract class BaseInterface {}

        @InputType({ description: "   " })
        class EmptyDescInput {
          @Field({ description: \`\` })
          emptyField!: string;
        }
      `,
      errors: [
        { messageId: "missingDescription", data: { target: "@ObjectType" } },
        { messageId: "missingDescription", data: { target: "@Field" } },
        { messageId: "missingDescription", data: { target: "@ObjectType" } },
        { messageId: "missingDescription", data: { target: "@InterfaceType" } },
        { messageId: "emptyDescription", data: { target: "@InputType" } },
        { messageId: "emptyDescription", data: { target: "@Field" } },
      ],
    },
    {
      code: /* typescript */ `
        import {
          Args,
          ID,
          Mutation,
          Query,
          ResolveField,
          Resolver,
          Subscription,
        } from "@nest-boot/graphql";

        @Resolver()
        class UserResolver {
          @Query(() => String)
          hello(
            @Args("id") id: string,
            @Args("code", ParsePipe) code: string,
            @Args("tag", { type: () => String }) tag: string,
            @Args({ name: "flag", type: () => Boolean }) flag: boolean,
          ) {
            return { id, code, tag, flag };
          }

          @Mutation(() => Boolean, {})
          save() {
            return true;
          }

          @Subscription(() => String, { description: undefined })
          events() {
            return null;
          }

          @ResolveField(() => String)
          computed() {
            return "";
          }

          @ResolveField("named", () => String)
          namedComputed() {
            return "";
          }
        }
      `,
      errors: [
        { messageId: "missingDescription", data: { target: "@Query" } },
        { messageId: "missingDescription", data: { target: "@Args" } },
        { messageId: "missingDescription", data: { target: "@Args" } },
        { messageId: "missingDescription", data: { target: "@Args" } },
        { messageId: "missingDescription", data: { target: "@Args" } },
        { messageId: "missingDescription", data: { target: "@Mutation" } },
        { messageId: "missingDescription", data: { target: "@Subscription" } },
        { messageId: "missingDescription", data: { target: "@ResolveField" } },
        { messageId: "missingDescription", data: { target: "@ResolveField" } },
      ],
    },
    {
      code: /* typescript */ `
        import { createUnionType, GraphQLModule, type GraphQLEnumOptions, Scalar } from "@nest-boot/graphql";
        import { GraphQLScalarType } from "graphql";

        enum Role {
          ADMIN = "admin",
          MEMBER = "member",
          GUEST = "guest",
        }

        GraphQLModule.forFeature({enums:[{type:Role,name:"Role"}]});

        const partial = {type:Role,
          name: "RolePartial",
          description: "Workspace roles.",
          valuesMap: {
            ADMIN: {},
            MEMBER: { description: "" },
          },
        } satisfies GraphQLEnumOptions;

        createUnionType({
          name: "ItemUnion",
          types: () => [] as const,
        });

        @Scalar("MissingDescScalar")
        class MissingDescScalar {}

        @Scalar("EmptyDescScalar")
        class EmptyDescScalar {
          description = "  ";
        }

        const RawScalar = new GraphQLScalarType({
          name: "RawScalar",
        });
      `,
      errors: [
        {
          messageId: "missingDescription",
          data: { target: "GraphQLEnumOptions" },
        },
        { messageId: "missingEnumValuesMap" },
        {
          messageId: "missingEnumValueDescription",
          data: { memberName: "GUEST" },
        },
        {
          messageId: "missingEnumValueDescription",
          data: { memberName: "ADMIN" },
        },
        {
          messageId: "emptyDescription",
          data: { target: "enum member 'MEMBER'" },
        },
        {
          messageId: "missingDescription",
          data: { target: "createUnionType" },
        },
        { messageId: "missingScalarDescription" },
        { messageId: "emptyDescription", data: { target: "@Scalar" } },
        {
          messageId: "missingDescription",
          data: { target: "GraphQLScalarType" },
        },
      ],
    },
  ],
});
