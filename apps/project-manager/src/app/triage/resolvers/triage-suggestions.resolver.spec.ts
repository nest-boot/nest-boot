import { Workspace } from '@nest-boot/auth';

import { issueSuggestionsSchema } from '@/app/issue/schemas/issue-suggestion.schema.js';
import type { IssueSuggestionService } from '@/app/issue/services/issue-suggestion.service.js';

import type { TriageAgent } from '../agents/triage.agent.js';
import { TriageSuggestionsResolver } from './triage-suggestions.resolver.js';

vi.mock('@nest-boot/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@nest-boot/auth')>()),
  PreAuthorize: () => () => undefined,
}));

it('publishes only the structured object returned by Mastra for this review', async () => {
  const workspace = new Workspace();
  const issueId = '0195f58d-70d6-7000-8912-123456789abc';
  const suggestions = [
    {
      type: 'LABEL',
      score: 88,
      labelId: '0195f58d-70d6-7000-8912-123456789abd',
      reasons: [{ text: 'Same area', references: [] }],
    },
  ];
  const generate = vi
    .fn<(prompt: string, options: unknown) => Promise<unknown>>()
    .mockResolvedValue({
      object: { suggestions },
      text: 'This review also used a lookup tool.',
    });
  const publish = vi.fn();
  const resolver = new TriageSuggestionsResolver(
    {
      prepare: vi
        .fn()
        .mockResolvedValue({ revision: 'revision', enabledTypes: ['LABEL'] }),
      publish,
    } as unknown as IssueSuggestionService,
    { generate } as unknown as TriageAgent,
  );

  await resolver.issueSuggestionsGenerate(workspace, issueId);

  expect(generate).toHaveBeenCalledWith(
    expect.stringContaining(issueId),
    expect.objectContaining({
      structuredOutput: {
        schema: issueSuggestionsSchema,
        errorStrategy: 'strict',
      },
      abortSignal: expect.any(AbortSignal),
    }),
  );
  expect(JSON.parse(generate.mock.calls[0][0]).enabledTypes).toEqual(['LABEL']);
  expect(generate.mock.calls[0][0]).not.toContain('"$schema"');
  expect(publish).toHaveBeenCalledWith(
    workspace,
    issueId,
    'revision',
    suggestions,
  );
  // A second Zod parse would clone the already validated suggestions.
  expect(publish.mock.calls[0][3]).toBe(suggestions);
});
