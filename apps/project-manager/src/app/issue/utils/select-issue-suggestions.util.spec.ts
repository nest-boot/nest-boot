import * as fc from 'fast-check';

import { IssueSuggestionType } from '../enums/issue-suggestion-type.enum.js';
import { selectIssueSuggestions } from './select-issue-suggestions.util.js';

const { SIMILAR_ISSUE, RELATED_ISSUE, LABEL } = IssueSuggestionType;
const report = '0195f58d-70d6-7000-8912-123456789abc';
const reasons = [{ text: 'Same issue', references: [] }];
const label = { type: LABEL, labelId: 'billing', score: 100, reasons } as const;
const self = {
  type: SIMILAR_ISSUE,
  suggestedIssueId: report.toUpperCase(),
  score: 100,
  reasons,
} as const;

it('selects one original by score, breaking ties in review order, regardless of higher-scoring routing proposals', async () => {
  await fc.assert(
    fc.property(
      fc.array(fc.integer({ min: 0, max: 100 }), {
        minLength: 1,
        maxLength: 16,
      }),
      (scores) => {
        const duplicates = scores.map(
          (score, i) =>
            ({
              type: SIMILAR_ISSUE,
              suggestedIssueId: String(i),
              score,
              reasons,
            }) as const,
        );
        const related = {
          ...duplicates[0],
          type: RELATED_ISSUE,
          score: 100,
        } as const;
        const types = [LABEL, RELATED_ISSUE, SIMILAR_ISSUE];
        const selected = selectIssueSuggestions(
          report,
          [label, self, related, ...duplicates],
          types,
          types,
        );
        expect(selected).toEqual([
          duplicates[scores.indexOf(Math.max(...scores))],
        ]);
      },
    ),
  );
});

it('keeps manual duplicate choices in score order and ignores disabled types and self links', () => {
  const first = { ...self, suggestedIssueId: 'original', score: 70 };
  const second = { ...self, suggestedIssueId: 'another', score: 90 };
  const candidates = [first, self, label, second];
  expect(
    selectIssueSuggestions(report, candidates, [LABEL, SIMILAR_ISSUE], [LABEL]),
  ).toEqual([label, second, first]);
  expect(selectIssueSuggestions(report, candidates, [LABEL], [LABEL])).toEqual([
    label,
  ]);
  expect(
    selectIssueSuggestions(
      report,
      [self, label],
      [LABEL, SIMILAR_ISSUE],
      [SIMILAR_ISSUE],
    ),
  ).toEqual([label]);
});
