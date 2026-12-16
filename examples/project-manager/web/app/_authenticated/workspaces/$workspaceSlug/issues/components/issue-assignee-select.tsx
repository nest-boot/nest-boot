import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { Select } from "@/components/thread-ui/select";
import { graphql } from "@/gql";
import { workspaceRequest } from "../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";

const membersQuery = graphql(`
  query IssueAssigneeChoices($after: String, $filter: WorkspaceMemberFilter) {
    selectedWorkspace {
      id
      members(first: 30, after: $after, filter: $filter) {
        edges {
          node {
            id
            name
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

export function IssueAssigneeSelect({
  assignee,
  onChange,
}: {
  assignee?: { id: string; name: string } | null;
  onChange: (assigneeId: string | null) => void;
}) {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const [failed, setFailed] = useState(false);
  const [value, setValue] = useState(assignee?.id ?? "none");
  const { data, loading, error, fetchMore } = useQuery(membersQuery, {
    variables: { filter: { type: { $eq: "USER" }, status: { $eq: "ACTIVE" } } },
    context: workspaceRequest(workspace.slug),
    fetchPolicy: "no-cache",
  });
  const page = data?.selectedWorkspace?.members;
  const next = page?.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  const options = new Map([
    ["none", t("unassigned")],
    ...(assignee ? [[assignee.id, assignee.name] as const] : []),
    ...(page?.edges.map(({ node }) => [node.id, node.name] as const) ?? []),
  ]);

  async function loadMore(after: string) {
    setFailed(false);
    try {
      await fetchMore({
        variables: { after },
        updateQuery: (previous, { fetchMoreResult }) => {
          const next = fetchMoreResult.selectedWorkspace;
          if (!next) return previous;
          return {
            selectedWorkspace: {
              ...next,
              members: {
                ...next.members,
                edges: [
                  ...(previous.selectedWorkspace?.members.edges ?? []),
                  ...next.members.edges,
                ],
              },
            },
          };
        },
      });
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="space-y-2">
      <Select<string>
        label={t("assignee")}
        value={value}
        items={[...options].map(([id, name]) => ({ value: id, label: name }))}
        onValueChange={(id) => {
          if (id) {
            setValue(id);
            onChange(id === "none" ? null : id);
          }
        }}
      />
      {(error || failed) && <p role="alert">{t("assignees_load_failed")}</p>}
      {next && (
        <Button
          size="sm"
          type="button"
          variant="outline"
          disabled={loading}
          onClick={() => void loadMore(next)}
        >
          {t("load_more_assignees")}
        </Button>
      )}
    </div>
  );
}
