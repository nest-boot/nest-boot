import { expect, it } from "vitest";
import { viewDefinition, viewValue } from "./saved-view-value.js";

it("round trips priority zero, null conditions and explicit ordering in an active view", () => {
  const value = {
    query: "release",
    columns: ["dueDate", "status"],
    filter: { priority: { $in: ["0", "2"] }, assignee_id: { $eq: null } },
    orderBy: { field: "NUMBER", direction: "ASC" as const },
  };
  const definition = viewDefinition("ISSUE", value);
  expect(definition.filter).toEqual({
    priority: { $in: [0, 2] },
    assignee_id: { $eq: null },
  });
  expect(viewValue("ISSUE", { ...definition, orderBy: value.orderBy })).toEqual(
    value,
  );
});

it("does not silently discard unsupported conditions when opening a view", () => {
  for (const filter of [
    { status_id: { $in: ["bad"] } },
    { archived_at: { $eq: null } },
    { archived_at: { $ne: null }, trashed_at: { $ne: null } },
    { priority: { $gt: 1 } },
  ]) {
    expect(
      viewValue("PROJECT", {
        columns: null,
        filter,
        orderBy: null,
        query: null,
      }),
    ).toBeUndefined();
  }
});

it("round trips the scope with the other saved conditions", () => {
  for (const field of ["archived_at", "trashed_at"]) {
    const filter = { [field]: { $ne: null } };
    for (const resource of ["PROJECT", "ISSUE"] as const) {
      const value = viewValue(resource, {
        columns: null,
        filter,
        orderBy: null,
        query: "launch",
      });
      expect(value?.filter).toEqual(filter);
      expect(viewDefinition(resource, value!).filter).toEqual(filter);
    }
  }
});

it("distinguishes default columns from a deliberately empty list", () => {
  const definition = {
    query: null,
    orderBy: null,
    filter: null,
    columns: null,
  };
  expect(viewValue("ISSUE", definition, ["status"])?.columns).toEqual([
    "status",
  ]);
  expect(
    viewValue("ISSUE", { ...definition, columns: [] }, ["status"])?.columns,
  ).toEqual([]);
});

it("skips removed or foreign columns while retaining the order of supported IDs", () => {
  const label = "label:0194d194-f1d7-7def-8c37-68e6cf4ebddb";
  const definition = {
    query: null,
    orderBy: null,
    filter: null,
    columns: [
      "description",
      "unknown",
      "label:bad",
      label,
      "project",
      "status",
    ],
  };
  expect(viewValue("ISSUE", definition)?.columns).toEqual([
    label,
    "project",
    "status",
  ]);
  expect(viewValue("PROJECT", definition)?.columns).toEqual([
    "description",
    label,
    "status",
  ]);
});
