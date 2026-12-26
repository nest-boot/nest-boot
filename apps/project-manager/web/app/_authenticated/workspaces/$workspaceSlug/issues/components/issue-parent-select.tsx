import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { Select } from "@/components/thread-ui/select";
import { graphql } from "@/gql";
import { workspaceRequest } from "../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";

const parentChoicesQuery = graphql(`
  query IssueParentChoices($after: String) {
    issues(first: 30, after: $after) {
      edges {
        node {
          id
          number
          title
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

export function IssueParentSelect({
  currentIssueId,
  parent,
  disabled,
  onChange,
}: {
  currentIssueId?: string;
  parent?: { id: string; number: number; title: string } | null;
  disabled?: boolean;
  onChange: (parentId: string | null) => void;
}) {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const [value, setValue] = useState(parent?.id ?? "none");
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);

  const { data, loading, error, fetchMore } = useQuery(parentChoicesQuery, {
    context: workspaceRequest(workspace.slug),
    fetchPolicy: "no-cache",
  });

  const page = data?.issues;
  const nextCursor = page?.pageInfo.hasNextPage
    ? page.pageInfo.endCursor
    : null;
  const options = new Map<string, string>([
    ["none", t("parent.none")],
    ...(parent
      ? ([[parent.id, `#${parent.number} · ${parent.title}`]] as const)
      : []),
    ...(page?.edges
      .filter(({ node }) => node.id !== currentIssueId)
      .map(
        ({ node }) => [node.id, `#${node.number} · ${node.title}`] as const,
      ) ?? []),
  ]);

  async function loadMore(after: string) {
    setLoadMoreFailed(false);
    try {
      await fetchMore({
        variables: { after },
        updateQuery: (previous, { fetchMoreResult }) => ({
          issues: {
            ...fetchMoreResult.issues,
            edges: [...previous.issues.edges, ...fetchMoreResult.issues.edges],
          },
        }),
      });
    } catch {
      setLoadMoreFailed(true);
    }
  }

  return (
    <div className="space-y-2">
      <Select<string>
        label={t("parent.label")}
        value={value}
        disabled={disabled || loading}
        items={[...options].map(([id, label]) => ({ value: id, label }))}
        onValueChange={(id) => {
          if (id) {
            setValue(id);
            onChange(id === "none" ? null : id);
          }
        }}
      />
      {(error || loadMoreFailed) && <p role="alert">{t("load_failed")}</p>}
      {nextCursor && (
        <Button
          type="button"
          variant="ghost"
          disabled={disabled || loading}
          onClick={() => void loadMore(nextCursor)}
        >
          {t("load_more_issues")}
        </Button>
      )}
    </div>
  );
}
