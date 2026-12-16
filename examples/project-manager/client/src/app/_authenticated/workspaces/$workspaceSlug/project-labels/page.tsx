import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { graphql } from "@/gql";

import { WorkspaceLabelSettings } from "../components/workspace-label-settings";

const labelsQuery = graphql(`
  query WorkspaceProjectLabels($after: String) {
    labels: projectLabels(first: 20, after: $after) {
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
  mutation CreateWorkspaceProjectLabel($input: CreateProjectLabelInput!) {
    createProjectLabel(input: $input) {
      id
    }
  }
`);
const updateLabel = graphql(`
  mutation UpdateWorkspaceProjectLabel(
    $id: ID!
    $input: UpdateProjectLabelInput!
  ) {
    updateProjectLabel(id: $id, input: $input) {
      id
    }
  }
`);
const deleteLabel = graphql(`
  mutation DeleteWorkspaceProjectLabel($id: ID!) {
    deleteProjectLabel(id: $id)
  }
`);

const documents = {
  list: labelsQuery,
  create: createLabel,
  update: updateLabel,
  remove: deleteLabel,
};

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/project-labels/",
)({ component: ProjectLabelsPage });

function ProjectLabelsPage() {
  const { t } = useTranslation("project");
  return (
    <WorkspaceLabelSettings
      subject="ProjectLabel"
      title={t("label_settings.title")}
      deleteDescription={t("label_settings.delete_description")}
      documents={documents}
    />
  );
}
