import { useQuery } from "@apollo/client/react";
import { graphql } from "@/gql/index.js";
import { workspaceRequest } from "../../components/workspace-form.js";
import { useIssueStatusName } from "./use-issue-status-name.js";

const workspaceIssueStatusesQuery = graphql(`
  query IssueWorkspaceIssueStatuses {
    selectedWorkspace {
      id
      issueStatuses(first: 100) {
        edges {
          node {
            id
            type
            name
          }
        }
      }
    }
  }
`);

export function useIssueStatusOptions(workspaceSelector: string, skip = false) {
  const statusName = useIssueStatusName();
  const workspaceIssueStatuses = useQuery(workspaceIssueStatusesQuery, {
    context: workspaceRequest(workspaceSelector),
    skip,
    fetchPolicy: "no-cache",
  });
  const statuses =
    workspaceIssueStatuses.data?.selectedWorkspace?.issueStatuses.edges.map(
      ({ node }) => node,
    ) ?? [];
  const statusOptions = statuses.map((status) => ({
    value: status.id,
    label: statusName(status),
    type: status.type,
  }));
  const defaultStatusId =
    statuses.find(({ type }) => type === "TRIAGE")?.id ??
    statuses.find(({ type }) => type === "BACKLOG")?.id;
  return { workspaceIssueStatuses, statusOptions, defaultStatusId };
}
