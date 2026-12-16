import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { Select } from "@/components/thread-ui/select";

import { workspaceRequest } from "../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";
import { projectLabelChoicesQuery } from "./project-labels";

export function ProjectLabelFilter({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const { t } = useTranslation(["project", "issue", "label"]);
  const { slug } = useSelectedWorkspaceContext();
  const { data, error, loading, fetchMore } = useQuery(
    projectLabelChoicesQuery,
    {
      context: workspaceRequest(slug),
      fetchPolicy: "no-cache",
    },
  );
  const [moreFailed, setMoreFailed] = useState(false);
  const labels = data?.labels;
  const next = labels?.pageInfo.hasNextPage ? labels.pageInfo.endCursor : null;

  async function loadMore(after: string) {
    setMoreFailed(false);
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
      setMoreFailed(true);
    }
  }

  return (
    <>
      <Select<string>
        label={t("label_settings.filter")}
        items={[
          { value: "all", label: t("issue:all_labels") },
          { value: "none", label: t("issue:no_label") },
          ...(labels?.edges.map(({ node }) => ({
            value: node.id,
            label: node.name,
          })) ?? []),
        ]}
        value={value ?? "all"}
        disabled={loading && !labels}
        error={error || moreFailed ? t("label:load_failed") : undefined}
        onValueChange={(selected) =>
          onChange(selected === "all" ? null : selected)
        }
      />
      {next && (
        <Button
          type="button"
          variant="outline"
          disabled={loading}
          onClick={() => void loadMore(next)}
        >
          {t("issue:load_more_labels")}
        </Button>
      )}
    </>
  );
}
