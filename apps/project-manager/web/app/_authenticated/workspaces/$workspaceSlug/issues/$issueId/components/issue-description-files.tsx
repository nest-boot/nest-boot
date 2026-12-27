import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";

import { graphql } from "@/gql";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context";
import { ConnectionNavigation } from "../../../components/connection-navigation";
import { FileLinks } from "../../../components/file-links";
import { workspaceRequest } from "../../../components/workspace-form";

const descriptionFilesQuery = graphql(`
  query IssueDescriptionFiles($issueId: ID!, $after: String) {
    issue(id: $issueId) {
      id
      descriptionFiles(first: 20, after: $after) {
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

export function IssueDescriptionFiles({ issueId }: { issueId: string }) {
  const { t } = useTranslation("file");
  const workspace = useSelectedWorkspaceContext();
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const { data, error } = useQuery(descriptionFilesQuery, {
    variables: { issueId, after: cursors.at(-1) },
    context: workspaceRequest(workspace.slug),
    fetchPolicy: "no-cache",
  });
  const page = data?.issue.descriptionFiles;
  if (!error && (!page || (page.edges.length === 0 && cursors.length === 1)))
    return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("description_files")}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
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
        </div>
      </CardContent>
    </Card>
  );
}
