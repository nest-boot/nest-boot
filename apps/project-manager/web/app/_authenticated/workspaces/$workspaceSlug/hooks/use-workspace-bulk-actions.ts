import { useApolloClient } from "@apollo/client/react";
import { bulkMutations, bulkStatus } from "@/graphql/bulk.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { connectionOptions } from "./use-workspace-connection.js";
import type { ResourceBulkAction } from "@/components/resource-bulk-actions.js";

export function useWorkspaceBulkActions() {
  const client = useApolloClient();
  const { slug } = useSelectedWorkspaceContext();

  function action(operation: keyof typeof bulkMutations): ResourceBulkAction {
    return async ({ criteria, signal, priority }) => {
      const options = connectionOptions(slug, signal, criteria);
      const result =
        operation === "issueBulkUpdate" || operation === "projectBulkUpdate"
          ? await client.mutate({
              ...options,
              mutation: bulkMutations[operation],
              variables: { ...criteria, input: { priority } },
            })
          : await client.mutate({
              ...options,
              mutation: bulkMutations[operation],
            });
      if (!result.data?.bulk) throw new Error("Missing bulk job");
      return result.data.bulk.job;
    };
  }

  async function getJob(id: string, signal: AbortSignal) {
    const { data } = await client.query({
      ...connectionOptions(slug, signal, { id }),
      query: bulkStatus,
    });
    if (!data?.job) throw new Error("Missing job status");
    return data.job;
  }

  return { action, getJob };
}
