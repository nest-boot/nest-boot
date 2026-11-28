import type { UIMessage } from "ai";

export type AgentMessage = UIMessage<
  unknown,
  {
    "issue-created": { id: string; identifier: string; title: string };
    "project-created": { id: string; name: string };
  }
>;

export interface AgentHistory {
  messages: Array<AgentMessage>;
  hasMore: boolean;
}

export interface AgentThread {
  id: string;
  title: string | null;
}

export interface AgentThreadPage {
  threads: Array<AgentThread>;
  hasMore: boolean;
}

export class AgentRequestError extends Error {
  constructor(readonly status: number) {
    super(`Workspace assistant request failed with HTTP ${status}`);
  }
}

export async function requestAgent<T>(
  workspaceSelector: string,
  path: string,
  options: Pick<RequestInit, "method" | "signal"> = {},
): Promise<T> {
  const response = await fetch(`/api/agent${path}`, {
    ...options,
    credentials: "include",
    headers: { "x-workspace": workspaceSelector },
  });
  if (!response.ok) {
    throw new AgentRequestError(response.status);
  }
  return (await response.json()) as T;
}
