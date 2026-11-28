import { toAISdkMessages } from '@mastra/ai-sdk/ui';
import type { MastraDBMessage } from '@mastra/core/agent';
import { getToolName, isToolUIPart } from 'ai';
import { z } from 'zod';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';

import type { WorkspaceAgentMessage } from '../types/workspace-agent-message.type.js';

const createdIssue = z.object({
  id: bigintIdSchema,
  identifier: z.string(),
  title: z.string(),
});
const createdProject = z.object({ id: bigintIdSchema, name: z.string() });

/**
 * Converts stored Mastra messages into the public chat history.
 * @param messages - Stored messages in chronological order.
 * @returns Text and confirmed creations suitable for the chat UI.
 */
export function toAgentHistory(
  messages: MastraDBMessage[],
): WorkspaceAgentMessage[] {
  const createdIds = new Set<string>();
  return toAISdkMessages(messages, { version: 'v7' }).flatMap(
    ({ id, role, parts }) => {
      if (role === 'system') {
        return [];
      }
      const visible: WorkspaceAgentMessage['parts'] = [];
      for (const part of parts) {
        if (part.type === 'text') {
          visible.push({ type: 'text', text: part.text });
          continue;
        }
        if (!isToolUIPart(part) || part.state !== 'output-available') {
          continue;
        }
        const name = getToolName(part);
        switch (name) {
          case 'createIssue': {
            const result = createdIssue.safeParse(part.output);
            if (result.success && !createdIds.has(result.data.id)) {
              createdIds.add(result.data.id);
              visible.push({ type: 'data-issue-created', data: result.data });
            }
            break;
          }
          case 'createProject': {
            const result = createdProject.safeParse(part.output);
            if (result.success && !createdIds.has(result.data.id)) {
              createdIds.add(result.data.id);
              visible.push({ type: 'data-project-created', data: result.data });
            }
            break;
          }
        }
      }
      return visible.length ? [{ id, role, parts: visible }] : [];
    },
  );
}
