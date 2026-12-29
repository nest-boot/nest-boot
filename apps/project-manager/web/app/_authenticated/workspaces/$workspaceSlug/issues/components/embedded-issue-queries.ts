import { graphql } from "@/gql/index.js";
import type { EmbeddedIssuePageFragment } from "@/gql/graphql.js";

export type EmbeddedIssue = EmbeddedIssuePageFragment["edges"][number]["node"];

export const embeddedIssuePage = graphql(`
  fragment EmbeddedIssuePage on IssueConnection {
    edges {
      node {
        id
        number
        title
        status {
          id
          color
          name
          type
        }
        assignee @include(if: $withMembers) {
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
`);

export const subIssuesQuery = graphql(`
  query IssueSubIssues(
    $id: ID!
    $first: Int!
    $after: String
    $filter: IssueFilter
    $query: String
    $orderBy: IssueOrder!
    $withMembers: Boolean!
  ) {
    issue(id: $id) {
      id
      children(
        first: $first
        after: $after
        filter: $filter
        query: $query
        orderBy: $orderBy
      ) {
        ...EmbeddedIssuePage @unmask
      }
    }
  }
`);

export const projectIssuesQuery = graphql(`
  query ProjectIssues(
    $id: ID!
    $first: Int!
    $after: String
    $filter: IssueFilter
    $query: String
    $orderBy: IssueOrder!
    $withMembers: Boolean!
  ) {
    project(id: $id) {
      id
      issues(
        first: $first
        after: $after
        filter: $filter
        query: $query
        orderBy: $orderBy
      ) {
        ...EmbeddedIssuePage @unmask
      }
    }
  }
`);

export const pickerIssuesQuery = graphql(`
  query PickerIssues(
    $first: Int!
    $after: String
    $filter: IssueFilter!
    $query: String
    $orderBy: IssueOrder!
    $withMembers: Boolean!
  ) {
    issues(
      first: $first
      after: $after
      filter: $filter
      query: $query
      orderBy: $orderBy
    ) {
      ...EmbeddedIssuePage @unmask
    }
  }
`);
