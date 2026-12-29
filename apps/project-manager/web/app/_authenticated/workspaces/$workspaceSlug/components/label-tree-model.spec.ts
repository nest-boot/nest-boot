import { describe, expect, it } from "vitest";
import { labelBranches } from "./label-tree-model.js";
import type { Label } from "../hooks/use-label-catalog.js";

const group: Label = {
  id: "g",
  name: "Platform",
  color: "#aa0000",
  isGroup: true,
  groupType: "SINGLE_SELECT",
  parent: null,
  retiredAt: null,
  createdAt: "2026-01-01T00:00:00Z",
};
const web: Label = {
  ...group,
  id: "w",
  name: "Web",
  parent: group,
  isGroup: false,
  groupType: null,
  createdAt: "2026-01-03T00:00:00Z",
};
const mobile: Label = {
  ...web,
  id: "m",
  name: "Mobile",
  createdAt: "2026-01-04T00:00:00Z",
  retiredAt: "2026-02-01T00:00:00Z",
};
const standalone: Label = {
  ...web,
  id: "s",
  name: "Bug",
  createdAt: "2026-01-02T00:00:00Z",
  parent: null,
};
const labels = [mobile, standalone, group, web];

describe("label branches", () => {
  it("keeps the group as context for matching children regardless of cursor order", () => {
    expect(labelBranches(labels, { query: " web ", filter: {} }, "en")).toEqual(
      [{ node: group, children: [web] }],
    );
    expect(
      labelBranches(
        labels,
        { query: "plat", filter: { state: { $in: ["archived"] } } },
        "en",
      ),
    ).toEqual([{ node: group, children: [mobile] }]);
  });
  it("sorts roots and children separately by creation time", () => {
    expect(
      labelBranches(
        labels,
        {
          query: "",
          filter: {},
          orderBy: { field: "CREATED_AT", direction: "DESC" },
        },
        "en",
      ),
    ).toEqual([
      { node: standalone, children: [] },
      { node: group, children: [mobile, web] },
    ]);
  });
  it("distinguishes ungrouped labels from groups and their children", () => {
    expect(
      labelBranches(
        labels,
        { query: "", filter: { group: { $in: ["none"] } } },
        "en",
      ),
    ).toEqual([{ node: standalone, children: [] }]);
    expect(
      labelBranches(
        labels,
        {
          query: "",
          filter: { group: { $in: ["g"] }, state: { $in: ["active"] } },
        },
        "en",
      ),
    ).toEqual([{ node: group, children: [web] }]);
  });
});
