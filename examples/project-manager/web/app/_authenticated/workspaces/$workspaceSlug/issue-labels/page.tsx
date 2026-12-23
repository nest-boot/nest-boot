import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { graphql } from "@/gql";

import { WorkspaceLabelSettings } from "../components/workspace-label-settings";

const labelsQuery = graphql(`
  query WorkspaceIssueLabels($after: String) {
    labels: issueLabels(first: 20, after: $after) {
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

const documents = {
  list: labelsQuery,
  create: issueLabelCreateMutation,
  update: issueLabelUpdateMutation,
  remove: issueLabelDeleteMutation,
};

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/issue-labels/",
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
