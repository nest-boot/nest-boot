import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./graphql-require-description.js";

const ruleTester = new RuleTester();

ruleTester.run("graphql-require-description", rule, {
  valid: [
    /* typescript */ `
      import { GraphQLModule, type GraphQLFeatureOptions } from "@nest-boot/graphql";
      class Article {}
      GraphQLModule.forFeature({ types: [Article] });

      function register(options: GraphQLFeatureOptions) {
        return GraphQLModule.forFeature(options);
      }
    `,
    /* typescript */ `
      import { GraphQLModule, type GraphQLEnumOptions } from "@nest-boot/graphql";
      enum Status {
        ACTIVE = "active",
        ARCHIVED = "archived",
      }

      const status = {
        type: Status,
        name: "Status",
        description: "Lifecycle status.",
        valuesMap: {
          ACTIVE: { description: "Active state." },
          ARCHIVED: { description: "Archived state." },
        },
      } satisfies GraphQLEnumOptions;
      GraphQLModule.forFeature({ enums: [status] });
    `,
    /* typescript */ `
      import { GraphQLModule } from "@nest-boot/graphql";

      function registerDynamic(names: string[]) {
        const dynamicEnum: Record<string, string> = {};
        const valuesMap: Record<string, { description: string }> = {};
        for (const name of names) {
          dynamicEnum[name] = name;
          valuesMap[name] = { description: \`Entry for \${name}.\` };
        }
        GraphQLModule.forFeature({ enums: [{
          type: dynamicEnum,
          name: "DynamicEnum",
          description: "Dynamically generated enum.",
          valuesMap,
        }] });
      }
    `,
  ],
  invalid: [
    {
      code: /* typescript */ `
        import { GraphQLModule, type GraphQLEnumOptions } from "@nest-boot/graphql";

        enum Role {
          ADMIN = "admin",
          MEMBER = "member",
          GUEST = "guest",
        }

        GraphQLModule.forFeature({ enums: [{ type: Role, name: "Role" }] });

        const partial = {
          type: Role,
          name: "RolePartial",
          description: "Workspace roles.",
          valuesMap: {
            ADMIN: {},
            MEMBER: { description: "" },
          },
        } satisfies GraphQLEnumOptions;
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
      ],
    },
  ],
});
