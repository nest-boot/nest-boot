import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./graphql-require-describe-enum-type.js";

const imports = `
  import { createDynamicEnumType, GraphQLModule as Gql, describeEnumType as describeStatus } from "@nest-boot/graphql";
  enum Status { READY = "ready" }
`;

new RuleTester().run("graphql-require-describe-enum-type", rule, {
  valid: [
    `${imports}
      describeStatus(Status, { name: "Status", description: "Status.", valuesMap: { READY: { description: "Ready." } } });
      Gql.forFeature({ enums: [Status] });
    `,
    `${imports}
      const Owner = createDynamicEnumType({ name: "Owner", description: "Owner." });
      const config = { type: Owner, values: { ISSUE: {} } };
      Gql.forFeature({ enums: [config, { ...config, values: { TASK: {} } }] });
    `,
    `${imports}
      import { Priority, feature } from "./external.js";
      Gql.forFeature({ enums: [Priority, { ...feature }, ...getEnums()] });
    `,
    `import * as gql from "@nest-boot/graphql";
      const Role = Object.freeze({ ADMIN: "admin" });
      gql.describeEnumType(Role, metadata);
      gql.GraphQLModule.forFeature({ enums: [Role] });
    `,
    `import { GraphQLModule, describeEnumType } from "unrelated";
      import { Status } from "./status.js";
      describeEnumType(Status, {});
      GraphQLModule.forFeature({ enums: [{ type: Status, name: "Status" }] });
    `,
    {
      filename: "owner.enum.ts",
      code: `${imports}
        export const Owner = createDynamicEnumType({ name: "Owner", description: "Owner." });
      `,
    },
  ],
  invalid: [
    {
      code: `${imports}
        import { Remote } from "./remote.enum.js";
        const Alias = Object.freeze(Remote);
        describeStatus(Alias, metadata);
      `,
      errors: [{ messageId: "location" }],
    },
    {
      code: `${imports}
        const config = { type: Status, name: "Status", valuesMap: {} };
        Gql.forFeature({ enums: [config] });
      `,
      errors: [{ messageId: "staticOptions" }],
    },
    {
      code: `import * as gql from "@nest-boot/graphql";
        import { Status } from "./status.enum.js";
        const base = { type: Status, name: "Status" };
        const enums = [{ ...base, description: "Status." }] as const;
        gql.GraphQLModule.forFeature({ enums });
      `,
      errors: [{ messageId: "staticOptions" }],
    },
    {
      filename: "status.enum.ts",
      code: `${imports}
        export const statusEnum = { type: Status, name: "Status", valuesMap: {} };
      `,
      errors: [{ messageId: "staticOptions" }],
    },
    {
      code: `${imports} Gql.forFeature({ enums: [Status] });`,
      errors: [{ messageId: "missing" }],
    },
    {
      code: `${imports}
        import { Remote } from "./remote.enum.js";
        describeStatus(Remote, metadata);
        function init() { describeStatus(Status, metadata); }
      `,
      errors: [{ messageId: "location" }, { messageId: "location" }],
    },
    {
      code: `${imports}
        describeStatus(Status, metadata);
        describeStatus(Status, other);
      `,
      errors: [{ messageId: "duplicate" }],
    },
  ],
});
