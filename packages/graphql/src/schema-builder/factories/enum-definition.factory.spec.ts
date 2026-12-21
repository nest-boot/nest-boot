import * as fc from "fast-check";
import type { GraphQLEnumValueConfigMap } from "graphql";

import { createDynamicEnumType } from "../../utils/create-dynamic-enum-type.util.js";
import { AstDefinitionNodeFactory } from "./ast-definition-node.factory.js";
import { EnumDefinitionFactory } from "./enum-definition.factory.js";

const factory = new EnumDefinitionFactory(new AstDefinitionNodeFactory());
const Owner = createDynamicEnumType({
  name: "Owner",
  description: "Record owners.",
});

const merge = (...contributions: GraphQLEnumValueConfigMap[]) =>
  factory.createAll(contributions.map((values) => ({ type: Owner, values })))[0]
    .type;

const implicit = Object.freeze({});
const explicit = { value: "ISSUE" };

it.each([
  [implicit, explicit],
  [explicit, implicit],
  [implicit, { value: undefined }],
])("deduplicates equivalent defaults %o and %o", (first, second) => {
  const type = merge({ ISSUE: first }, { ISSUE: second });
  expect(type.getValues()).toHaveLength(1);
  expect(type.coerceInputValue("ISSUE")).toBe("ISSUE");
  expect(type.coerceOutputValue("ISSUE")).toBe("ISSUE");
});

it.each([null, false, 0, ""])("preserves the explicit value %j", (value) => {
  const type = merge({ ISSUE: { value } }, { PROJECT: {} });
  expect(type.coerceInputValue("ISSUE")).toBe(value);
  expect(type.coerceOutputValue(value)).toBe("ISSUE");
});

const conflicts: GraphQLEnumValueConfigMap[] = [
  { ISSUE: { value: "Issue" } },
  { ISSUE: { value: "ISSUE", description: "Different description" } },
  { PROJECT: { value: "ISSUE" } },
];

it.each(conflicts)(
  "rejects a conflict with the implicit value in %j",
  (other) => {
    expect(() => merge({ ISSUE: implicit }, other)).toThrow(
      "Conflicting GraphQL enum definitions for Owner",
    );
  },
);

it("merges overlapping features independently of registration order", async () => {
  const feature = fc.shuffledSubarray(
    ["ISSUE", "TASK", "NOTE", "FILE", "VIEW"],
    { minLength: 1 },
  );
  await fc.assert(
    fc.property(
      fc.array(feature, { minLength: 2, maxLength: 6 }),
      (features) => {
        const names = [...new Set(features.flat())].sort();
        const contributions = features.map((keys, index) =>
          Object.fromEntries(
            keys.map((name) => [name, index % 2 ? { value: name } : {}]),
          ),
        );
        for (const order of [contributions, [...contributions].reverse()]) {
          const type = merge(...order);
          expect(type.getValues().map(({ name }) => name)).toEqual(names);
          for (const name of names) {
            expect(type.coerceInputValue(name)).toBe(name);
            expect(type.coerceOutputValue(name)).toBe(name);
          }
        }
      },
    ),
  );
});

it("stores metadata on a fresh reference and keeps members local to the schema", () => {
  const options = {
    name: "Scope",
    description: "Allowed scopes.",
    directives: ["@internal"],
  };
  const type = createDynamicEnumType(options);
  expect(createDynamicEnumType(options)).not.toBe(type);
  expect(Object.isFrozen(type)).toBe(true);
  options.directives.length = 0;
  const [definition] = factory.createAll([
    { type, values: { READ: {} } },
    { type, values: { WRITE: {} } },
  ]);
  expect(definition.enumRef).toBe(type);
  expect(definition.type.description).toBe("Allowed scopes.");
  expect(definition.type.astNode?.directives?.[0].name.value).toBe("internal");
  expect(Object.keys(type)).toEqual([]);
});

it("rejects missing or invalid metadata at declaration time", () => {
  expect(() =>
    createDynamicEnumType({ name: "bad name", description: "Owners." }),
  ).toThrow();
  expect(() =>
    createDynamicEnumType({ name: "Owner", description: " " }),
  ).toThrow("description");
});

it("requires a factory reference and only member values for dynamic contributions", () => {
  const values = { ISSUE: {} };
  // @ts-expect-error A plain object cannot be used as a dynamic enum.
  expect(() => factory.createAll([{ type: {}, values }])).toThrow(
    "createDynamicEnumType",
  );
  expect(() =>
    // @ts-expect-error Features cannot override the type declaration.
    factory.createAll([{ type: Owner, values, name: "Alias" }]),
  ).toThrow("{ type, values }");
  // @ts-expect-error A dynamic enum registration must supply values.
  expect(() => factory.createAll([Owner])).toThrow("{ type, values }");
});
