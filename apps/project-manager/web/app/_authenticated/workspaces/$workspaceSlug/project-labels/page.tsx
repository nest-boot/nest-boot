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

const projectLabelCreateMutation = graphql(`
  mutation ProjectLabelCreate($input: ProjectLabelCreateInput!) {
    projectLabelCreate(input: $input) {
      id
    }
  }
`);
const projectLabelUpdateMutation = graphql(`
  mutation ProjectLabelUpdate($id: ID!, $input: ProjectLabelUpdateInput!) {
    projectLabelUpdate(id: $id, input: $input) {
      id
    }
  }
`);
const projectLabelDeleteMutation = graphql(`
  mutation ProjectLabelDelete($id: ID!) {
    projectLabelDelete(id: $id)
  }
`);

const documents = {
  list: labelsQuery,
  create: projectLabelCreateMutation,
  update: projectLabelUpdateMutation,
  remove: projectLabelDeleteMutation,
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
