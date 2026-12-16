import { describe, expect, it } from "vitest";

import {
  toDirectedRelationInput,
  toRelationPerspective,
} from "./issue-relation-perspective";

describe("issue-relation-perspective", () => {
  const currentId = "0195b6f0-0000-7000-8000-000000000001";
  const otherId = "0195b6f0-0000-7000-8000-000000000002";

  it("maps outgoing and incoming IssueRelationType edges to UI perspectives", () => {
    expect(toRelationPerspective("BLOCKS", "outgoing")).toBe("BLOCKS");
    expect(toRelationPerspective("BLOCKS", "incoming")).toBe("BLOCKED_BY");
    expect(toRelationPerspective("DUPLICATE", "outgoing")).toBe("DUPLICATE");
    expect(toRelationPerspective("DUPLICATE", "incoming")).toBe(
      "DUPLICATED_BY",
    );
    expect(toRelationPerspective("RELATED", "outgoing")).toBe("RELATED");
    expect(toRelationPerspective("RELATED", "incoming")).toBe("RELATED");
  });

  it("orients directed endpoints for reverse UI perspectives while preserving outgoing ones", () => {
    expect(toDirectedRelationInput(currentId, otherId, "BLOCKS")).toEqual({
      issueId: currentId,
      relatedIssueId: otherId,
      type: "BLOCKS",
    });
    expect(toDirectedRelationInput(currentId, otherId, "BLOCKED_BY")).toEqual({
      issueId: otherId,
      relatedIssueId: currentId,
      type: "BLOCKS",
    });
    expect(toDirectedRelationInput(currentId, otherId, "DUPLICATE")).toEqual({
      issueId: currentId,
      relatedIssueId: otherId,
      type: "DUPLICATE",
    });
    expect(
      toDirectedRelationInput(currentId, otherId, "DUPLICATED_BY"),
    ).toEqual({
      issueId: otherId,
      relatedIssueId: currentId,
      type: "DUPLICATE",
    });
    expect(toDirectedRelationInput(currentId, otherId, "RELATED")).toEqual({
      issueId: currentId,
      relatedIssueId: otherId,
      type: "RELATED",
    });
  });
});
