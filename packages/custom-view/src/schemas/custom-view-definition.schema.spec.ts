import { customViewDefinitionSchema } from "./custom-view-definition.schema.js";

it("distinguishes default layouts from empty or ordered visible columns", () => {
  for (const columns of [undefined, null, [], ["status", "assignee.name"]]) {
    expect(customViewDefinitionSchema.parse({ columns }).columns).toEqual(
      columns,
    );
  }
});

it("rejects invalid column IDs and unbounded layouts", () => {
  for (const columns of [
    ["status", "status"],
    [""],
    [" "],
    ["a".repeat(129)],
    Array.from({ length: 129 }, (_, i) => String(i)),
  ]) {
    expect(customViewDefinitionSchema.safeParse({ columns }).success).toBe(
      false,
    );
  }
});
