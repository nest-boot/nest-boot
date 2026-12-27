import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { IssueSuggestionReferenceType } from '../enums/issue-suggestion-reference-type.enum.js';
import { IssueSuggestionType } from '../enums/issue-suggestion-type.enum.js';

const reference = z.strictObject({
  type: z.enum(IssueSuggestionReferenceType),
  id: uuidIdSchema,
});
const reason = z.strictObject({
  text: z.string().trim().min(1),
  references: z.array(reference),
});
const evidence = {
  score: z
    .int()
    .min(0)
    .max(100)
    .describe(
      'Strength of the recommendation from 0 to 100, higher for stronger supporting evidence.',
    ),
  reasons: z.array(reason).min(1),
};

export const issueSuggestionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal(IssueSuggestionType.ASSIGNEE),
    assigneeId: uuidIdSchema,
    ...evidence,
  }),
  z.strictObject({
    type: z.literal(IssueSuggestionType.PROJECT),
    projectId: uuidIdSchema,
    ...evidence,
  }),
  z.strictObject({
    type: z.literal(IssueSuggestionType.LABEL),
    labelId: uuidIdSchema,
    ...evidence,
  }),
  z.strictObject({
    type: z.literal(IssueSuggestionType.RELATED_ISSUE),
    suggestedIssueId: uuidIdSchema,
    ...evidence,
  }),
  z.strictObject({
    type: z.literal(IssueSuggestionType.SIMILAR_ISSUE),
    suggestedIssueId: uuidIdSchema,
    ...evidence,
  }),
]);
export const issueSuggestionsSchema = z.strictObject({
  suggestions: z.array(issueSuggestionSchema).max(20),
});
export type SuggestionCandidate = z.output<typeof issueSuggestionSchema>;
export type SuggestionReason = z.output<typeof reason>;
