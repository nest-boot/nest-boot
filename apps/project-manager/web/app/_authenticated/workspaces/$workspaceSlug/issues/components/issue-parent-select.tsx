import { GitFork } from "lucide-react";
import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { graphql } from "@/gql/index.js";
import { PropertySelect } from "@/components/thread-ui/property-list/index.js";
import { workspaceRequest } from "../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import type { PropertySelectProps } from "@/components/thread-ui/property-list/index.js";

const parentChoicesQuery = graphql(`
  query IssueParentChoices($after: String, $query: String) {
    issues(first: 30, after: $after, query: $query) {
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
  variant,
  value = parent?.id,
  onChange,
}: {
  currentIssueId?: string;
  parent?: { id: string; number: number; title: string } | null;
  disabled?: boolean;
  variant?: PropertySelectProps["variant"];
  value?: string | null;
  onChange: (parentId: string | null) => void;
}) {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();

  const [query, setQuery] = useState("");
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);

  const { data, loading, error, fetchMore } = useQuery(parentChoicesQuery, {
    context: workspaceRequest(workspace.slug),
    variables: { query: query || undefined },
    fetchPolicy: "no-cache",
  });

  const page = data?.issues;
  const nextCursor = page?.pageInfo.hasNextPage
    ? page.pageInfo.endCursor
    : null;
  const options = new Map<string, string>([
    ...(query ? [] : [["none", t("parent.none")] as const]),
    ...(!query && parent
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
    <div className="min-w-0 space-y-2">
      <PropertySelect
        icon={<GitFork aria-hidden />}
        emptyValue="none"
        variant={variant}
        label={t("parent.label")}
        value={value ?? "none"}
        disabled={disabled || (variant === "field" && loading)}
        search={{
          query,
          onQueryChange: setQuery,
          loading,
          error: error || loadMoreFailed ? t("load_failed") : undefined,
          loadMore: nextCursor ? () => void loadMore(nextCursor) : null,
          loadMoreLabel: t("load_more_issues"),
        }}
        items={[...options].map(([id, label]) => ({ value: id, label }))}
        onValueChange={(id) => {
          if (id) {
            onChange(id === "none" ? null : id);
          }
        }}
      />
    </div>
  );
}
