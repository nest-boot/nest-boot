import { useQuery } from "@apollo/client/react";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { workspaceRequest } from "../../components/workspace-form.js";
import {
  issueStatusColor,
  useIssueStatusName,
} from "./use-issue-status-name.js";

const workspaceIssueStatusesQuery = graphql(`
  query IssueWorkspaceIssueStatuses($query: String, $withDefault: Boolean!) {
    selectedWorkspace {
      id
      settings @include(if: $withDefault) {
        defaultIssueStatus {
          id
        }
      }
      issueStatuses(first: 100, query: $query) {
        edges {
          node {
            id
            type
            color
            name
          }
        }
      }
    }
  }
`);

export function useIssueStatusOptions(
  workspaceSelector: string,
  skip = false,
  query = "",
) {
  const ability = useAbility();
  const statusName = useIssueStatusName();
  const workspaceIssueStatuses = useQuery(workspaceIssueStatusesQuery, {
    context: workspaceRequest(workspaceSelector),
    skip,
    variables: {
      query: query || undefined,
      withDefault: !query && ability.can("read", "Cycle"),
    },
    fetchPolicy: "no-cache",
  });
  const statuses =
    workspaceIssueStatuses.data?.selectedWorkspace?.issueStatuses.edges.map(
      ({ node }) => node,
    ) ?? [];
  const statusOptions = statuses.map((status) => ({
    value: status.id,
    label: statusName(status),
    name: status.name,
    type: status.type,
    color: issueStatusColor(status),
  }));
  const defaultStatusId =
    workspaceIssueStatuses.data?.selectedWorkspace?.settings?.defaultIssueStatus
      .id;
  return { workspaceIssueStatuses, statusOptions, defaultStatusId };
}
