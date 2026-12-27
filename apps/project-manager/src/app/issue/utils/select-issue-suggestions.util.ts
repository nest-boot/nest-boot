import { IssueSuggestionType } from '../enums/issue-suggestion-type.enum.js';
import type { SuggestionCandidate } from '../schemas/issue-suggestion.schema.js';

/**
 * @param issueId - Issue under review.
 * @param candidates - Proposals returned by the reviewer.
 * @param enabledTypes - Types available to this caller.
 * @param autoApplyTypes - Types applied during generation.
 * @returns Proposals in score order, keeping model order for ties.
 */
export function selectIssueSuggestions(
  issueId: string,
  candidates: SuggestionCandidate[],
  enabledTypes: IssueSuggestionType[],
  autoApplyTypes: IssueSuggestionType[],
) {
  const ranked = candidates
    .filter(
      (candidate) =>
        enabledTypes.includes(candidate.type) &&
        (!('suggestedIssueId' in candidate) ||
          candidate.suggestedIssueId.toLowerCase() !== issueId),
    )
    .sort((a, b) => b.score - a.score);

  // A duplicate has one original and no remaining work to route.
  if (autoApplyTypes.includes(IssueSuggestionType.SIMILAR_ISSUE)) {
    const duplicate = ranked.find(
      (candidate) => candidate.type === IssueSuggestionType.SIMILAR_ISSUE,
    );
    if (duplicate) {
      return [duplicate];
    }
  }
  return ranked;
}
