import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./graphql-require-description.js";

const ruleTester = new RuleTester();

ruleTester.run("graphql-require-description", rule, {
  valid: [
    /* typescript */ `
      import { describeEnumType, GraphQLModule } from "@nest-boot/graphql";
      enum Status { ACTIVE = "ACTIVE" }
      describeEnumType(Status, {
        name: "Status",
        description: "Lifecycle status.",
        valuesMap: { ACTIVE: { description: "Active state." } },
      });
      GraphQLModule.forFeature({ enums: [Status] });
    `,
    /* typescript */ `
      import { GraphQLModule, type GraphQLFeatureOptions } from "@nest-boot/graphql";
      class Article {}
      GraphQLModule.forFeature({ types: [Article] });

      function register(options: GraphQLFeatureOptions) {
        return GraphQLModule.forFeature(options);
      }
    `,
    /* typescript */ `
      import { createDynamicEnumType, GraphQLModule, type GraphQLEnumOptions } from "@nest-boot/graphql";
      const type = createDynamicEnumType({
        name: "Status",
        description: "Lifecycle status.",
      });
      const status = {
        type,
        values: { ACTIVE: { value: "active" }, ARCHIVED: { value: "archived" } },
      } satisfies GraphQLEnumOptions;
      GraphQLModule.forFeature({ enums: [status] });
    `,
  ],
  invalid: [
    {
      code: /* typescript */ `
        import { describeEnumType as describeStatus } from "@nest-boot/graphql";
        enum Status { ACTIVE = "ACTIVE", ARCHIVED = "ARCHIVED" }
        describeStatus(Status, {
          name: "Status",
          description: " ",
          valuesMap: { ACTIVE: { description: "" } },
        });
      `,
      errors: [
        { messageId: "emptyDescription" },
        {
          messageId: "missingEnumValueDescription",
          data: { memberName: "ARCHIVED" },
        },
        { messageId: "emptyDescription" },
      ],
    },
    {
      code: /* typescript */ `
        import { describeEnumType, createDynamicEnumType, GraphQLModule, type GraphQLEnumOptions } from "@nest-boot/graphql";

        enum Role {
          ADMIN = "ADMIN",
          MEMBER = "MEMBER",
          GUEST = "GUEST",
        }

        const type = createDynamicEnumType({name:"Access"});
        const dynamic = { type, values: { READ: {} } } satisfies GraphQLEnumOptions;
        GraphQLModule.forFeature({ enums: [dynamic] });
        describeEnumType(Role, { name: "Role", description: "Workspace roles." });

        describeEnumType(Role, {
          name: "RolePartial",
          description: "Workspace roles.",
          valuesMap: {
            ADMIN: {},
            MEMBER: { description: "" },
          },
        });
      `,
      errors: [
        {
          messageId: "missingDescription",
          data: { target: "createDynamicEnumType" },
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
      ],
    },
  ],
});
