import { useMutation } from "@apollo/client/react";

import { graphql } from "@/gql/index.js";

import { workspaceRequest } from "../../components/workspace-form.js";
import { useIssueStatusOptions } from "./use-issue-status-options.js";
import { useIssueStatusName } from "./use-issue-status-name.js";

import type { WorkspaceIssueListQuery } from "@/gql/graphql.js";

const issueArchiveMutation = graphql(`
  mutation IssueArchive($id: ID!) {
    issueArchive(id: $id) {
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
const issuesQuery = graphql(`
  query WorkspaceIssueList(
    $first: Int!
    $after: String
    $withLabels: Boolean!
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
      first: $first
      after: $after
      orderBy: $orderBy
    ) {
      edges {
        node {
          id
          number
          title
          description
          labelIds @include(if: $withLabels)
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
export function useIssueList(workspaceSelector: string) {
  const statusName = useIssueStatusName();
  const request = workspaceRequest(workspaceSelector);
  const [issueArchive] = useMutation(issueArchiveMutation, {
    context: request,
  });
  const [issueUnarchive] = useMutation(issueUnarchiveMutation, {
    context: request,
  });
  const [issueDelete] = useMutation(issueDeleteMutation, { context: request });
  const { workspaceIssueStatuses, statusOptions, defaultStatusId } =
    useIssueStatusOptions(workspaceSelector);
  return {
    issuesQuery,
    issuesCountQuery,
    issueArchive,
    issueUnarchive,
    issueDelete,
    statusName,
    workspaceIssueStatuses,
    statusOptions,
    defaultStatusId,
  };
}
