import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { Select } from "@/components/thread-ui/select";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { formValue, workspaceRequest } from "../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";

const labelsQuery = graphql(`
  query IssueFilterLabels($after: String) {
    labels(first: 30, after: $after) {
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
`);

export function IssueListFilters({
  labelId,
  onSearch,
  onLabelChange,
}: {
  labelId: string | null;
  onSearch: (search: string) => void;
  onLabelChange: (labelId: string | null) => void;
}) {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const canReadLabels = ability.can("read", "IssueLabel");
  const [loadFailed, setLoadFailed] = useState(false);
  const { data, error, loading, fetchMore } = useQuery(labelsQuery, {
    context: workspaceRequest(workspace.slug),
    fetchPolicy: "no-cache",
    skip: !canReadLabels,
  });
  const page = data?.labels;
  const next = page?.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;

  async function loadMore(after: string) {
    setLoadFailed(false);
    try {
      await fetchMore({
        variables: { after },
        updateQuery: (previous, { fetchMoreResult }) => ({
          labels: {
            ...fetchMoreResult.labels,
            edges: [...previous.labels.edges, ...fetchMoreResult.labels.edges],
          },
        }),
      });
    } catch {
      setLoadFailed(true);
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onSearch(
            formValue(new FormData(event.currentTarget), "search").trim(),
          );
        }}
      >
        <Input
          name="search"
          type="search"
          label={t("search_issues")}
          maxLength={240}
        />
        <Button variant="outline" type="submit">
          {t("search_action")}
        </Button>
      </form>
      {canReadLabels && (
        <>
          <Select<string>
            className="w-auto min-w-40"
            label={t("filter_label")}
            value={labelId ?? "all"}
            items={[
              { value: "all", label: t("all_labels") },
              ...(page?.edges.map(({ node }) => ({
                value: node.id,
                label: node.name,
              })) ?? []),
            ]}
            onValueChange={(id) => {
              if (id) onLabelChange(id === "all" ? null : id);
            }}
          />
          {next && (
            <Button
              size="sm"
              variant="outline"
              disabled={loading}
              onClick={() => void loadMore(next)}
            >
              {t("load_more_labels")}
            </Button>
          )}
          {(loadFailed || error) && (
            <p role="alert">{t("labels_load_failed")}</p>
          )}
        </>
      )}
    </div>
  );
}
