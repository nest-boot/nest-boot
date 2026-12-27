import * as fc from 'fast-check';

import { issueSuggestionSchema } from './issue-suggestion.schema.js';

describe('Issue suggestion model output', () => {
  const proposal = {
    type: 'LABEL',
    labelId: '0195f58d-70d6-7000-8912-123456789abc',
    reasons: [{ text: 'A matching area', references: [] }],
  };
  it('accepts an integer recommendation score from 0 through 100 only on the proposal', async () => {
    await fc.assert(
      fc.property(
        fc.oneof(
          fc.integer({ min: -200, max: 200 }),
          fc.double(),
          fc.constantFrom(0, 100),
        ),
        (score) => {
          expect(
            issueSuggestionSchema.safeParse({ ...proposal, score }).success,
          ).toBe(Number.isInteger(score) && score >= 0 && score <= 100);
        },
      ),
    );
  });
  it.each([
    { rank: 1 },
    { score: 98, rank: 1 },
    { score: 98, assigneeId: proposal.labelId },
    { score: 98, type: 'PROJECT' },
    { score: 98, reasons: [] },
    { score: 98, reasons: [{ text: '   ', references: [] }] },
    { score: 98, reasons: [{ text: 'Evidence', references: [], score: 80 }] },
    {
      score: 98,
      reasons: [{ text: 'Evidence', references: [], id: proposal.labelId }],
    },
  ])('rejects invalid generated data %j', (invalid) => {
    expect(
      issueSuggestionSchema.safeParse({ ...proposal, ...invalid }).success,
    ).toBe(false);
  });
});
