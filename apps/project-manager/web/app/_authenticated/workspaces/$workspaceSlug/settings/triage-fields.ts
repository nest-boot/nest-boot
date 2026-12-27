import { Box, Copy, Link2, Tags, UserRound } from "lucide-react";
import type { IssueSuggestionType } from "@/gql/graphql.js";
import type { LucideIcon } from "lucide-react";

export const triageFields = [
  ["ASSIGNEE", "triageIntelligenceAssigneeMode", UserRound],
  ["PROJECT", "triageIntelligenceProjectMode", Box],
  ["LABEL", "triageIntelligenceLabelMode", Tags],
  ["RELATED_ISSUE", "triageIntelligenceRelatedIssueMode", Link2],
  ["SIMILAR_ISSUE", "triageIntelligenceSimilarIssueMode", Copy],
] as const satisfies ReadonlyArray<
  readonly [IssueSuggestionType, string, LucideIcon]
>;
