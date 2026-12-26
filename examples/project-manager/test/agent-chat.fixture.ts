import { randomUUID } from 'node:crypto';

export const agentConversationHistory = `
  query AgentConversationHistory($id: ID!, $last: Int = 40, $before: String) {
    agentConversation(id: $id) {
      messages(last: $last, before: $before) {
        edges { node { id role parts } }
        pageInfo { startCursor hasPreviousPage }
      }
    }
  }
`;

/**
 * Builds a submit-message request using the AI SDK chat route format.
 * @param text - The latest user message.
 * @param threadId - Existing thread, if continuing a conversation.
 * @returns A chat request carrying the new message only.
 */
export function agentChatBody(text: string, threadId?: string) {
  return {
    trigger: 'submit-message',
    ...(threadId && { id: threadId, memory: { thread: threadId } }),
    messages: [
      { id: randomUUID(), role: 'user', parts: [{ type: 'text', text }] },
    ],
  };
}
