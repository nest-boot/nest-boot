import { graphql } from "@/gql";
import { workspaceRequest } from "../components/workspace-form";

import type { AgentConversationHistoryQuery } from "@/gql/graphql";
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
  pageInfo: {
    hasPreviousPage: boolean;
    startCursor?: string | null;
  };
}

export const agentConversations = graphql(`
  query WorkspaceAgentConversations($after: String) {
    agentConversations(first: 20, after: $after) {
      edges {
        node {
          id
          title
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

export const agentConversationCreateMutation = graphql(`
  mutation AgentConversationCreate {
    agentConversationCreate {
      id
    }
  }
`);

export const agentConversationHistory = graphql(`
  query AgentConversationHistory($id: ID!, $before: String) {
    agentConversation(id: $id) {
      id
      messages(last: 40, before: $before) {
        edges {
          node {
            id
            role
            parts
          }
        }
        pageInfo {
          startCursor
          hasPreviousPage
        }
      }
    }
  }
`);

export function agentRequestContext(workspaceSlug: string) {
  return { ...workspaceRequest(workspaceSlug), queryDeduplication: false };
}

export function toAgentHistory({
  edges,
  pageInfo,
}: NonNullable<
  AgentConversationHistoryQuery["agentConversation"]
>["messages"]): AgentHistory {
  return {
    messages: edges.map(({ node: { id, role, parts } }) => ({
      id,
      role: role as AgentMessage["role"],
      parts: parts as AgentMessage["parts"],
    })),
    pageInfo,
  };
}
