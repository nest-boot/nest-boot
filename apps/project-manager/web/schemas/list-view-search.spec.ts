import { describe, expect, it } from "vitest";
import { fileSearchSchema } from "./file-search-schema.js";
import { issueSearchSchema } from "./issue-search-schema.js";
import { projectSearchSchema } from "./project-search-schema.js";
import {
  hasListConditions,
  scopeFilters,
  viewScope,
} from "./list-view-search.js";

const id = "0194d194-f1d7-7def-8c37-68e6cf4ebddb";
for (const [resource, schema] of [
  ["issue", issueSearchSchema],
  ["project", projectSearchSchema],
] as const) {
  describe(resource + " view search", () => {
    it("normalizes presets and trusts explicit filter conditions", () => {
      expect(schema.parse({}).viewId).toBe("active");
      expect(schema.parse({ viewId: "invalid" }).viewId).toBe("active");
      for (const viewId of ["archive", "trash"] as const) {
        const filter = scopeFilters[viewId];
        expect(schema.parse({ viewId })).toMatchObject({ viewId, filter });
        expect(schema.parse({ filter })).toMatchObject({ viewId, filter });
        expect(schema.parse({ viewId: "active", filter })).toMatchObject({
          viewId,
          filter,
        });
        expect(schema.parse({ viewId: id, filter })).toMatchObject({
          viewId: id,
          filter,
        });
        expect(viewScope(filter)).toBe(viewId);
        expect(hasListConditions({ query: "", filter })).toBe(false);
        expect(hasListConditions({ query: "release", filter })).toBe(true);
      }
    });
    it("retains lowercase custom IDs and other conditions across serialization", () => {
      const filter = { status_id: { $in: [id] }, ...scopeFilters.archive };
      const parsed = schema.parse({
        viewId: id.toUpperCase(),
        filter,
        query: "release",
      });
      expect(parsed).toMatchObject({ viewId: id, query: "release", filter });
      expect(schema.parse(JSON.parse(JSON.stringify(parsed)))).toEqual(parsed);
    });
    it("rejects malformed or contradictory predicates", () => {
      for (const filter of [
        { archived_at: { $eq: null } },
        { trashed_at: { $ne: "bad" } },
        { ...scopeFilters.archive, ...scopeFilters.trash },
      ]) {
        expect(schema.safeParse({ filter }).success).toBe(false);
      }
    });
  });
}

it("resolves file presets without overwriting explicit filters or retaining foreign columns", () => {
  expect(fileSearchSchema.parse({}).viewId).toBe("all");
  for (const [viewId, used] of [
    ["used", true],
    ["unused", false],
  ] as const) {
    expect(fileSearchSchema.parse({ viewId }).filter).toEqual({
      used: { $eq: used },
    });
    expect(fileSearchSchema.parse({ viewId, filter: {} }).filter).toEqual({});
  }
  expect(
    fileSearchSchema.parse({
      viewId: id.toUpperCase(),
      filter: { used: false },
      columns: ["used", "size", "status", "labelColumn", "size"],
    }),
  ).toMatchObject({
    viewId: id,
    filter: { used: false },
    columns: ["used", "size"],
  });
});
