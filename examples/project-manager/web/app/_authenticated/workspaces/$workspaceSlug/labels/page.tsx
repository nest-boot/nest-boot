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

const labelCreateMutation = graphql(`
  mutation LabelCreate($input: LabelCreateInput!) {
    labelCreate(input: $input) {
      id
    }
  }
`);
const labelUpdateMutation = graphql(`
  mutation LabelUpdate($id: ID!, $input: LabelUpdateInput!) {
    labelUpdate(id: $id, input: $input) {
      id
    }
  }
`);
const labelDeleteMutation = graphql(`
  mutation LabelDelete($id: ID!) {
    labelDelete(id: $id)
  }
`);

const documents = {
  list: labelsQuery,
  create: labelCreateMutation,
  update: labelUpdateMutation,
  remove: labelDeleteMutation,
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
