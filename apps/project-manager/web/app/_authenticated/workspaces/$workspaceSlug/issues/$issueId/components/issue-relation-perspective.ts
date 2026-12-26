import type { IssueRelationType } from "@/gql/graphql";

export type RelationPerspective =
  | "BLOCKS"
  | "BLOCKED_BY"
  | "RELATED"
  | "DUPLICATE"
  | "DUPLICATED_BY";

export function toRelationPerspective(
  type: IssueRelationType,
  direction: "outgoing" | "incoming",
): RelationPerspective {
  if (direction === "outgoing") {
    switch (type) {
      case "BLOCKS":
        return "BLOCKS";
      case "DUPLICATE":
        return "DUPLICATE";
      case "RELATED":
        return "RELATED";
    }
  }
  switch (type) {
    case "BLOCKS":
      return "BLOCKED_BY";
    case "DUPLICATE":
      return "DUPLICATED_BY";
    case "RELATED":
      return "RELATED";
  }
}

export function toDirectedRelationInput(
  currentIssueId: string,
  otherIssueId: string,
  perspective: RelationPerspective,
): {
  issueId: string;
  relatedIssueId: string;
  type: IssueRelationType;
} {
  switch (perspective) {
    case "BLOCKED_BY":
      return {
        issueId: otherIssueId,
        relatedIssueId: currentIssueId,
        type: "BLOCKS",
      };
    case "DUPLICATED_BY":
      return {
        issueId: otherIssueId,
        relatedIssueId: currentIssueId,
        type: "DUPLICATE",
      };
    case "BLOCKS":
    case "RELATED":
    case "DUPLICATE":
      return {
        issueId: currentIssueId,
        relatedIssueId: otherIssueId,
        type: perspective,
      };
  }
}
