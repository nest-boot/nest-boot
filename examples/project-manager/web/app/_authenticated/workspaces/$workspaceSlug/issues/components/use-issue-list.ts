import { useMutation, useQuery } from "@apollo/client/react";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";

import { workspaceRequest } from "../../components/workspace-form.js";
import { useIssueStatusName } from "./use-issue-status-name.js";
import type { IssueSearch } from "@/schemas/issue-search-schema.js";
import type { WorkspaceIssueListQuery } from "@/gql/graphql.js";

const issueArchiveMutation = graphql(`
  mutation IssueArchive($id: ID!) {
    issueArchive(id: $id) {
      id
    }
  }
`);
const issueMoveMutation = graphql(`
  mutation IssueMove($id: ID!, $input: IssueMoveInput!) {
    issueMove(id: $id, input: $input) {
      id
    }
  }
`);
const issueUnarchiveMutation = graphql(`
  mutation IssueUnarchive($id: ID!) {
    issueUnarchive(id: $id) {
      id
    }
  }
`);
const issueDeleteMutation = graphql(`
  mutation IssueDelete($id: ID!) {
    issueDelete(id: $id)
  }
`);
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

const issuesQuery = graphql(`
  query WorkspaceIssueList(
    $after: String
    $orderBy: IssueOrder!
    $withCycles: Boolean!
    $includeArchived: Boolean!
    $includeTrashed: Boolean!
    $filter: IssueFilter
    $query: String
  ) {
    issues(
      includeArchived: $includeArchived
      includeTrashed: $includeTrashed
      filter: $filter
      query: $query
      first: 30
      after: $after
      orderBy: $orderBy
    ) {
      edges {
        node {
          id
          number
          title
          description
          dueDate
          estimate
          startedAt
          completedAt
          canceledAt
          assignee {
            id
            name
          }
          status {
            id
            type
            name
          }
          priority
          cycle @include(if: $withCycles) {
            id
            number
          }
          parent {
            id
            number
            title
          }
          project {
            id
            name
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);
const issuesCountQuery = graphql(`
  query WorkspaceIssueCount(
    $includeArchived: Boolean!
    $includeTrashed: Boolean!
    $filter: IssueFilter
    $query: String
  ) {
    issuesCount(
      includeArchived: $includeArchived
      includeTrashed: $includeTrashed
      filter: $filter
      query: $query
    ) {
      count
      precision
    }
  }
`);

export type ListedIssue =
  WorkspaceIssueListQuery["issues"]["edges"][number]["node"];
export type IssueView = "ACTIVE" | "ARCHIVED" | "DELETED";
const issueViewFilters = {
  ACTIVE: null,
  ARCHIVED: { archived_at: { $ne: null } },
  DELETED: { trashed_at: { $ne: null } },
};

export function useIssueList({
  workspaceSelector,
  view,
  search,
  after,
}: {
  workspaceSelector: string;
  view: IssueView;
  search: IssueSearch;

  after: string | null | undefined;
}) {
  const ability = useAbility();
  const statusName = useIssueStatusName();
  const request = workspaceRequest(workspaceSelector);
  const [issueArchive] = useMutation(issueArchiveMutation, {
    context: request,
  });
  const [issueUnarchive] = useMutation(issueUnarchiveMutation, {
    context: request,
  });
  const [issueMove] = useMutation(issueMoveMutation, { context: request });
  const [issueDelete] = useMutation(issueDeleteMutation, { context: request });
  const workspaceIssueStatuses = useQuery(workspaceIssueStatusesQuery, {
    context: request,
    fetchPolicy: "no-cache",
  });
  const mergedFilter: Record<string, unknown> = {
    ...search.filter,
    ...issueViewFilters[view],
  };
  const priority = search.filter?.priority;
  if (Array.isArray(priority))
    mergedFilter.priority = { $in: priority.map(Number) };
  else if (priority?.$in)
    mergedFilter.priority = { $in: priority.$in.map(Number) };
  else if (priority?.$nin)
    mergedFilter.priority = { $nin: priority.$nin.map(Number) };
  const filters = {
    includeArchived: view === "ARCHIVED",
    includeTrashed: view === "DELETED",
    filter: Object.keys(mergedFilter).length > 0 ? mergedFilter : null,
    query: search.query || null,
  };
  const { data, loading, error, refetch } = useQuery(issuesQuery, {
    variables: {
      ...filters,
      after,
      withCycles: ability.can("read", "Cycle"),
      orderBy: search.orderBy,
    },
    context: request,
    fetchPolicy: "no-cache",
  });
  const { data: countData, refetch: refetchCount } = useQuery(
    issuesCountQuery,
    {
      variables: filters,
      context: request,
      fetchPolicy: "no-cache",
    },
  );
  const count = countData?.issuesCount;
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
  const page = data?.issues;

  return {
    issueArchive,
    issueUnarchive,
    issueMove,
    issueDelete,
    statusName,
    page,
    loading,
    error,
    refetch,
    count,
    refetchCount,
    workspaceIssueStatuses,
    statusOptions,
    defaultStatusId,
  };
}
