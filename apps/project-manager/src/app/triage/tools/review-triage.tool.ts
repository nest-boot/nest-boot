import type {
  ToolExecuteCallContext,
  ToolExecutionContext,
} from '@mastra/core/tools';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { Issue } from '@/app/issue/entities/issue.entity.js';

import { TriageAgent } from '../agents/triage.agent.js';

const inputSchema = z.strictObject({
  prompt: z
    .string()
    .trim()
    .min(1)
    .describe(
      'Review request with issue numbers or the inbox scope and the user’s language.',
    ),
});

@MastraAuthorize('read', Issue)
@Injectable()
export class ReviewTriageTool extends BaseTool({
  description:
    'Ask the read-only triage reviewer to check duplicates and recommend next steps for specific issues or the inbox.',
  inputSchema,
  outputSchema: z.object({ review: z.string() }),
}) {
  constructor(private readonly triageAgent: TriageAgent) {
    super();
  }

  async execute(
    { prompt }: z.output<typeof inputSchema>,
    context?: ToolExecuteCallContext<ToolExecutionContext>,
  ) {
    // Keep the review stateless. Native delegation inherits the main chat's memory.
    const result = await this.triageAgent.generate(prompt, {
      abortSignal: context?.abortSignal,
    });
    return { review: result.text };
  }
}
