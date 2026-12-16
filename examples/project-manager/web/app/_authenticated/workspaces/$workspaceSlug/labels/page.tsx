import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { graphql } from "@/gql";

import { WorkspaceLabelSettings } from "../components/workspace-label-settings";

const labelsQuery = graphql(`
  query WorkspaceLabels($after: String) {
    labels(first: 20, after: $after) {
      edges {
        node {
          id
          name
          color
          description
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

const createLabel = graphql(`
  mutation CreateWorkspaceLabel($input: CreateLabelInput!) {
    createLabel(input: $input) {
      id
    }
  }
`);
const updateLabel = graphql(`
  mutation UpdateWorkspaceLabel($id: ID!, $input: UpdateLabelInput!) {
    updateLabel(id: $id, input: $input) {
      id
    }
  }
`);
const deleteLabel = graphql(`
  mutation DeleteWorkspaceLabel($id: ID!) {
    deleteLabel(id: $id)
  }
`);

const documents = {
  list: labelsQuery,
  create: createLabel,
  update: updateLabel,
  remove: deleteLabel,
};

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/labels/",
)({ component: LabelsPage });

function LabelsPage() {
  const { t } = useTranslation("label");
  return (
    <WorkspaceLabelSettings
      subject="IssueLabel"
      title={t("title")}
      deleteDescription={t("delete_description")}
      documents={documents}
    />
  );
}
