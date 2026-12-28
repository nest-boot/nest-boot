import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button/index.js";
import { useListSort } from "@/hooks/use-list-sort.js";
import { useAbility } from "@/contexts/ability-context.js";

import {
  namedOption,
  projectLabelOption,
  useFilterOptions,
} from "../../hooks/use-filter-options.js";

import { workspaceRequest } from "../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { useProjectStatusOptions } from "./use-project-status-options.js";
import { projectLabelChoicesQuery } from "./project-labels.js";
import type { DataFilterField } from "@/components/thread-ui/data-filter/index.js";

export function useProjectListFilters(includeArchived: boolean) {
  const sort = useListSort(["NAME", "PRIORITY", "UPDATED_AT", "CREATED_AT"]);
  const ability = useAbility();
  const canReadLabels = ability.can("read", "ProjectLabel");
  const statuses = useProjectStatusOptions(includeArchived);
  const { t } = useTranslation(["project", "label"]);
  const { slug } = useSelectedWorkspaceContext();
  const { data, error, loading, fetchMore } = useQuery(
    projectLabelChoicesQuery,
    {
      context: workspaceRequest(slug),
      skip: !canReadLabels,
      fetchPolicy: "no-cache",
    },
  );
  const [moreFailed, setMoreFailed] = useState(false);
  const labels = data?.labels;
  const options = useFilterOptions();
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

  const fields: Array<DataFilterField> = [];
  if (ability.can("read", "ProjectStatus"))
    fields.push({
      field: "status_id",
      type: "select",
      label: t("common:field.status"),
      options: statuses.options,
      operators: ["$in"],
    });
  if (canReadLabels)
    fields.push({
      field: "label_id",
      type: "select",
      label: t("label:field"),
      ...options(
        labels?.edges.map(({ node }) => node).filter((node) => !node.isGroup),
        projectLabelOption,
        namedOption,
      ),
      operators: ["$in"],
    });
  if (canReadLabels)
    fields.push({
      field: "label_group_id",
      type: "select",
      label: t("label:group"),
      ...options(
        labels?.edges.map(({ node }) => node).filter((node) => node.isGroup),
        projectLabelOption,
        namedOption,
      ),
      operators: ["$in"],
    });
  return {
    filters: fields,
    search: { "aria-label": t("list.search"), maxLength: 240 },
    sort,
    feedback: (
      <>
        {(error || moreFailed) && <p role="alert">{t("label:load_failed")}</p>}
        {statuses.error && (
          <p role="alert">{t("status_settings.load_failed")}</p>
        )}
        {next && (
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => void loadMore(next)}
          >
            {t("label:load_more")}
          </Button>
        )}
      </>
    ),
  };
}
