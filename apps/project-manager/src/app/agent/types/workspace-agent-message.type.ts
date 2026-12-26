import type { UIMessage } from 'ai';

export type WorkspaceAgentMessage = UIMessage<
  unknown,
  {
    'issue-created': { id: string; identifier: string; title: string };
    'project-created': { id: string; name: string };
  }
>;
