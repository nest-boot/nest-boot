import { toAISdkMessages } from '@mastra/ai-sdk/ui';
import type { MastraDBMessage } from '@mastra/core/agent';
import { getToolName, isToolUIPart } from 'ai';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import type { WorkspaceAgentMessage } from '../types/workspace-agent-message.type.js';

const createdIssue = z.object({
  id: uuidIdSchema,
  identifier: z.string(),
  title: z.string(),
});
const createdProject = z.object({ id: uuidIdSchema, name: z.string() });

/**
 * Projects a stored Mastra message into the parts exposed to the chat UI.
 * @param message - The stored Mastra message.
 * @returns Visible text and confirmed issue or project creations.
 */
export function toAgentMessageParts(
  message: MastraDBMessage,
): WorkspaceAgentMessage['parts'] {
  const { role, content } = message;
  if (
    role === 'system' ||
    role === 'signal' ||
    content.parts.some(
      ({ type }) => type === 'data-signal' || type === 'data-user-message',
    ) ||
    (role === 'user' &&
      (content.metadata?.systemReminder !== undefined ||
        Object.hasOwn(content.metadata ?? {}, 'dynamicAgentsMdReminder') ||
        content.parts
          .find((part) => part.type === 'text')
          ?.text.startsWith('<system-reminder')))
  ) {
    return [];
  }

  const createdIds = new Set<string>();
  const visible: WorkspaceAgentMessage['parts'] = [];
  for (const { parts } of toAISdkMessages([message], { version: 'v7' })) {
    for (const part of parts) {
      if (part.type === 'text') {
        visible.push({ type: 'text', text: part.text });
        continue;
      }
      if (!isToolUIPart(part) || part.state !== 'output-available') {
        continue;
      }
      switch (getToolName(part)) {
        case 'create_issue': {
          const result = createdIssue.safeParse(part.output);
          if (result.success && !createdIds.has(result.data.id)) {
            createdIds.add(result.data.id);
            visible.push({ type: 'data-issue-created', data: result.data });
          }
          break;
        }
        case 'create_project': {
          const result = createdProject.safeParse(part.output);
          if (result.success && !createdIds.has(result.data.id)) {
            createdIds.add(result.data.id);
            visible.push({ type: 'data-project-created', data: result.data });
          }
          break;
        }
      }
    }
  }
  return visible;
}
