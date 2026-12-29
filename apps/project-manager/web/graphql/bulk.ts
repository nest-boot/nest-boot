import { graphql } from "@/gql/index.js";

export const bulkMutations = {
  issueBulkArchive: graphql(`
    mutation IssueBulkArchive(
      $customViewId: ID
      $filter: IssueFilter
      $query: String
    ) {
      bulk: issueBulkArchive(
        customViewId: $customViewId
        filter: $filter
        query: $query
      ) {
        job {
          id
          status
          progress
        }
      }
    }
  `),
  issueBulkUnarchive: graphql(`
    mutation IssueBulkUnarchive(
      $customViewId: ID
      $filter: IssueFilter
      $query: String
    ) {
      bulk: issueBulkUnarchive(
        customViewId: $customViewId
        filter: $filter
        query: $query
      ) {
        job {
          id
          status
          progress
        }
      }
    }
  `),
  issueBulkUpdate: graphql(`
    mutation IssueBulkUpdate(
      $customViewId: ID
      $filter: IssueFilter
      $query: String
      $input: IssueBulkUpdateInput!
    ) {
      bulk: issueBulkUpdate(
        customViewId: $customViewId
        filter: $filter
        query: $query
        input: $input
      ) {
        job {
          id
          status
          progress
        }
      }
    }
  `),
  issueBulkDelete: graphql(`
    mutation IssueBulkDelete(
      $customViewId: ID
      $filter: IssueFilter
      $query: String
    ) {
      bulk: issueBulkDelete(
        customViewId: $customViewId
        filter: $filter
        query: $query
      ) {
        job {
          id
          status
          progress
        }
      }
    }
  `),
  projectBulkArchive: graphql(`
    mutation ProjectBulkArchive(
      $customViewId: ID
      $filter: ProjectFilter
      $query: String
    ) {
      bulk: projectBulkArchive(
        customViewId: $customViewId
        filter: $filter
        query: $query
      ) {
        job {
          id
          status
          progress
        }
      }
    }
  `),
  projectBulkUnarchive: graphql(`
    mutation ProjectBulkUnarchive(
      $customViewId: ID
      $filter: ProjectFilter
      $query: String
    ) {
      bulk: projectBulkUnarchive(
        customViewId: $customViewId
        filter: $filter
        query: $query
      ) {
        job {
          id
          status
          progress
        }
      }
    }
  `),
  projectBulkUpdate: graphql(`
    mutation ProjectBulkUpdate(
      $customViewId: ID
      $filter: ProjectFilter
      $query: String
      $input: ProjectBulkUpdateInput!
    ) {
      bulk: projectBulkUpdate(
        customViewId: $customViewId
        filter: $filter
        query: $query
        input: $input
      ) {
        job {
          id
          status
          progress
        }
      }
    }
  `),
  projectBulkDelete: graphql(`
    mutation ProjectBulkDelete(
      $customViewId: ID
      $filter: ProjectFilter
      $query: String
    ) {
      bulk: projectBulkDelete(
        customViewId: $customViewId
        filter: $filter
        query: $query
      ) {
        job {
          id
          status
          progress
        }
      }
    }
  `),
  workspaceFileBulkDelete: graphql(`
    mutation WorkspaceFileBulkDelete(
      $customViewId: ID
      $filter: WorkspaceFileFilter
      $query: String
    ) {
      bulk: workspaceFileBulkDelete(
        customViewId: $customViewId
        filter: $filter
        query: $query
      ) {
        job {
          id
          status
          progress
        }
      }
    }
  `),
  agentSkillBulkDelete: graphql(`
    mutation AgentSkillBulkDelete(
      $customViewId: ID
      $filter: AgentSkillFilter
      $query: String
    ) {
      bulk: agentSkillBulkDelete(
        customViewId: $customViewId
        filter: $filter
        query: $query
      ) {
        job {
          id
          status
          progress
        }
      }
    }
  `),
} as const;
export const bulkStatus = graphql(`
  query BulkStatus($id: ID!) {
    workspaceJob(id: $id) {
      id
      status
      progress
    }
  }
`);

export const bulkHistory = graphql(`
  query BulkHistory($after: String, $filter: JobFilter) {
    workspaceJobs(first: 15, after: $after, filter: $filter) {
      edges {
        node {
          id
          createdAt
          status
          progress
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);
