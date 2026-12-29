import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { graphql } from "@/gql";

import { WorkspaceLabelSettings } from "../../components/workspace-label-settings.js";

const labelsQuery = graphql(`
  query WorkspaceIssueLabels($after: String) {
    labels: issueLabels(first: 100, after: $after) {
      edges {
        node {
          id
          name
          color
          description
          createdAt
          groupType
          isGroup
          retiredAt
          parent {
            id
            name
            groupType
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

const issueLabelCreateMutation = graphql(`
  mutation IssueLabelCreate($input: IssueLabelCreateInput!) {
    issueLabelCreate(input: $input) {
      id
    }
  }
`);
const issueLabelUpdateMutation = graphql(`
  mutation IssueLabelUpdate($id: ID!, $input: IssueLabelUpdateInput!) {
    issueLabelUpdate(id: $id, input: $input) {
      id
    }
  }
`);
const issueLabelDeleteMutation = graphql(`
  mutation IssueLabelDelete($id: ID!) {
    issueLabelDelete(id: $id)
  }
`);

const move = graphql(`
  mutation IssueLabelsMove($ids: [ID!]!, $parentId: ID) {
    issueLabelsMove(ids: $ids, parentId: $parentId)
  }
`);
const dissolve = graphql(`
  mutation IssueLabelDissolve($id: ID!) {
    issueLabelDissolve(id: $id)
  }
`);
const retire = graphql(`
  mutation IssueLabelRetire($id: ID!) {
    issueLabelRetire(id: $id) {
      id
    }
  }
`);
const restore = graphql(`
  mutation IssueLabelRestore($id: ID!) {
    issueLabelRestore(id: $id) {
      id
    }
  }
`);
const documents = {
  retire,
  restore,
  move,
  dissolve,
  list: labelsQuery,
  create: issueLabelCreateMutation,
  update: issueLabelUpdateMutation,
  remove: issueLabelDeleteMutation,
};

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/settings/issue-labels/",
)({ component: IssueLabelsPage });

function IssueLabelsPage() {
  const { t } = useTranslation("issue");
  return (
    <WorkspaceLabelSettings
      subject="IssueLabel"
      title={t("label_settings.title")}
      deleteDescription={t("label_settings.delete_description")}
      documents={documents}
    />
  );
}
