import { graphql } from "@/gql";

export const IssueCommentDocuments = {
  roots: graphql(`
    query IssueComments($id: ID!, $after: String) {
      source: issue(id: $id) {
        id
        page: comments(first: 10, after: $after) {
          edges {
            node {
              ...IssueThreadItem @unmask
              children(last: 5) {
                edges {
                  node {
                    ...IssueReply @unmask
                  }
                }
                pageInfo {
                  hasPreviousPage
                  startCursor
                }
              }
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
    query IssueCommentReplies($id: ID!, $before: String!) {
      source: issueComment(id: $id) {
        id
        page: children(last: 15, before: $before) {
          edges {
            node {
              ...IssueReply @unmask
            }
          }
          pageInfo {
            hasPreviousPage
            startCursor
          }
        }
      }
    }
  `),
  files: graphql(`
    query IssueCommentFiles($id: ID!) {
      source: issueComment(id: $id) {
        id
        bodyFiles(first: 20) {
          edges {
            node {
              id
              filename
              url
            }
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
  fragment IssueReply on IssueComment {
    ...IssueThreadItem @unmask
    children(last: 5) {
      edges {
        node {
          ...IssueThreadItem @unmask
        }
      }
      pageInfo {
        hasPreviousPage
        startCursor
      }
    }
  }
`);

graphql(`
  fragment IssueThreadItem on IssueComment {
    id
    body
    createdAt
    createdBy {
      id
      name
    }
  }
`);

export const ProjectCommentDocuments = {
  roots: graphql(`
    query ProjectComments($id: ID!, $after: String) {
      source: project(id: $id) {
        id
        page: comments(first: 10, after: $after) {
          edges {
            node {
              ...ProjectThreadItem @unmask
              children(last: 5) {
                edges {
                  node {
                    ...ProjectReply @unmask
                  }
                }
                pageInfo {
                  hasPreviousPage
                  startCursor
                }
              }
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
    query ProjectCommentReplies($id: ID!, $before: String!) {
      source: projectComment(id: $id) {
        id
        page: children(last: 15, before: $before) {
          edges {
            node {
              ...ProjectReply @unmask
            }
          }
          pageInfo {
            hasPreviousPage
            startCursor
          }
        }
      }
    }
  `),
  files: graphql(`
    query ProjectCommentFiles($id: ID!) {
      source: projectComment(id: $id) {
        id
        bodyFiles(first: 20) {
          edges {
            node {
              id
              filename
              url
            }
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
  fragment ProjectReply on ProjectComment {
    ...ProjectThreadItem @unmask
    children(last: 5) {
      edges {
        node {
          ...ProjectThreadItem @unmask
        }
      }
      pageInfo {
        hasPreviousPage
        startCursor
      }
    }
  }
`);

graphql(`
  fragment ProjectThreadItem on ProjectComment {
    id
    body
    createdAt
    createdBy {
      id
      name
    }
  }
`);
