import { graphql } from "@/gql/index.js";

export const viewFields = graphql(`
  fragment WorkspaceListView on WorkspaceCustomView {
    id
    name
    shared
    ownerId
    definition {
      columns
      query
      filter
      orderBy {
        field
        direction
      }
    }
  }
`);

export const viewsQuery = graphql(`
  query WorkspaceCustomViews(
    $resourceType: WorkspaceCustomViewResourceType!
    $after: String
  ) {
    workspaceCustomViews(
      resourceType: $resourceType
      first: 100
      after: $after
    ) {
      edges {
        node {
          ...WorkspaceListView @unmask
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

export const createView = graphql(`
  mutation WorkspaceCustomViewCreate($input: WorkspaceCustomViewCreateInput!) {
    workspaceCustomViewCreate(input: $input) {
      ...WorkspaceListView @unmask
    }
  }
`);

export const updateView = graphql(`
  mutation WorkspaceCustomViewUpdate($input: WorkspaceCustomViewUpdateInput!) {
    workspaceCustomViewUpdate(input: $input) {
      ...WorkspaceListView @unmask
    }
  }
`);

export const deleteView = graphql(`
  mutation WorkspaceCustomViewDelete($id: ID!) {
    workspaceCustomViewDelete(id: $id)
  }
`);
