import { graphql } from "@/gql";

export const IssueCommentDocuments = {
  roots: graphql(`
    query IssueComments($id: ID!, $after: String, $showFiles: Boolean!) {
      source: issue(id: $id) {
        id
        page: comments(first: 15, after: $after) {
          edges {
            node {
              ...IssueThreadItem @unmask
            }
          }
          pageInfo {
            hasNextPage
            endCursor
          }
        }
      }
    }
  `),
  replies: graphql(`
    query IssueCommentReplies($id: ID!, $after: String, $showFiles: Boolean!) {
      source: issueComment(id: $id) {
        id
        page: children(first: 15, after: $after) {
          edges {
            node {
              ...IssueThreadItem @unmask
            }
          }
          pageInfo {
            hasNextPage
            endCursor
          }
        }
      }
    }
  `),
  create: graphql(`
    mutation IssueCommentCreate($id: ID!, $body: String!, $parentId: ID) {
      issueCommentCreate(
        input: { issueId: $id, body: $body, parentId: $parentId }
      ) {
        id
      }
    }
  `),
  update: graphql(`
    mutation IssueCommentUpdate($id: ID!, $body: String!) {
      issueCommentUpdate(id: $id, input: { body: $body }) {
        id
      }
    }
  `),
  remove: graphql(`
    mutation IssueCommentDelete($id: ID!) {
      issueCommentDelete(id: $id)
    }
  `),
};

graphql(`
  fragment IssueThreadItem on IssueComment {
    id
    body
    createdAt
    createdBy {
      id
      name
    }
    hasChildren
    bodyFiles(first: 20) @include(if: $showFiles) {
      edges {
        node {
          id
          filename
          url
        }
      }
    }
  }
`);

export const ProjectCommentDocuments = {
  roots: graphql(`
    query ProjectComments($id: ID!, $after: String, $showFiles: Boolean!) {
      source: project(id: $id) {
        id
        page: comments(first: 15, after: $after) {
          edges {
            node {
              ...ProjectThreadItem @unmask
            }
          }
          pageInfo {
            hasNextPage
            endCursor
          }
        }
      }
    }
  `),
  replies: graphql(`
    query ProjectCommentReplies(
      $id: ID!
      $after: String
      $showFiles: Boolean!
    ) {
      source: projectComment(id: $id) {
        id
        page: children(first: 15, after: $after) {
          edges {
            node {
              ...ProjectThreadItem @unmask
            }
          }
          pageInfo {
            hasNextPage
            endCursor
          }
        }
      }
    }
  `),
  create: graphql(`
    mutation ProjectCommentCreate($id: ID!, $body: String!, $parentId: ID) {
      projectCommentCreate(
        input: { projectId: $id, body: $body, parentId: $parentId }
      ) {
        id
      }
    }
  `),
  update: graphql(`
    mutation ProjectCommentUpdate($id: ID!, $body: String!) {
      projectCommentUpdate(id: $id, input: { body: $body }) {
        id
      }
    }
  `),
  remove: graphql(`
    mutation ProjectCommentDelete($id: ID!) {
      projectCommentDelete(id: $id)
    }
  `),
};

graphql(`
  fragment ProjectThreadItem on ProjectComment {
    id
    body
    createdAt
    createdBy {
      id
      name
    }
    hasChildren
    bodyFiles(first: 20) @include(if: $showFiles) {
      edges {
        node {
          id
          filename
          url
        }
      }
    }
  }
`);
