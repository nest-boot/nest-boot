import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { graphql } from "@/gql";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context";
import { ConnectionNavigation } from "../../../components/connection-navigation";
import { FileLinks } from "../../../components/file-links";
import { workspaceRequest } from "../../../components/workspace-form";

const attachmentsQuery = graphql(`
  query IssueAttachments($issueId: ID!, $after: String) {
    issue(id: $issueId) {
      id
      files(first: 20, after: $after) {
        edges {
          node {
            id
            filename
            url
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`);

export function IssueFiles({ issueId }: { issueId: string }) {
  const { t } = useTranslation("file");
  const workspace = useSelectedWorkspaceContext();
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const { data, error } = useQuery(attachmentsQuery, {
    variables: { issueId, after: cursors.at(-1) },
    context: workspaceRequest(workspace.slug),
    fetchPolicy: "no-cache",
  });
  const page = data?.issue.files;
  if (!error && (!page || (page.edges.length === 0 && cursors.length === 1)))
    return null;

  return (
    <section className="space-y-2">
      <h2 className="font-medium">{t("attachments")}</h2>
      {error && <p role="alert">{t("load_failed")}</p>}
      {page && (
        <>
          <FileLinks files={page.edges.map(({ node }) => node)} />
          <ConnectionNavigation
            cursors={cursors}
            setCursors={setCursors}
            pageInfo={page.pageInfo}
          />
        </>
      )}
    </section>
  );
}
