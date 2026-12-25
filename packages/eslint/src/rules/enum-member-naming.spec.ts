import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./enum-member-naming.js";

new RuleTester().run("enum-member-naming", rule, {
  valid: [
    'export enum IssueEstimationType { NOT_USED = "NOT_USED", T_SHIRT = "T_SHIRT" }',
    "const enum Version { HTTP2 = 'HTTP2', V_2 = 'V_2', 'X' = 'X' }",
    'const aliases = { ready: "ready" } as const',
  ],
  invalid: [
    ...["inProgress", "Pending", "_OPEN", "DONE_", "T__SHIRT", "中文"].map(
      (name) => ({
        code: `enum State { ${name} = "${name}" }`,
        errors: [{ messageId: "invalidName" as const, data: { name } }],
      }),
    ),
    {
      code: 'enum State { "not-used" = "not-used" }',
      errors: [{ messageId: "invalidName" }],
    },
    ...['"ready"', '"OTHER"', "1", "OTHER", '"RE" + "ADY"', "`READY`"].map(
      (value) => ({
        code: `export enum State { READY = ${value} }`,
        errors: [
          { messageId: "invalidValue" as const, data: { name: "READY" } },
        ],
        output: null,
      }),
    ),
    {
      code: 'const enum State { ACTIVE, DONE = "done", FINE = "FINE" }',
      errors: [{ messageId: "invalidValue" }, { messageId: "invalidValue" }],
    },
  ],
});
