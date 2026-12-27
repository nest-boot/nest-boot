import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { DataFilter } from "@/components/thread-ui/data-filter/index.js";
import { useListSort } from "@/hooks/use-list-sort.js";
import { useAbility } from "@/contexts/ability-context.js";
import {
  namedOption,
  projectLabelOption,
  useFilterOptions,
} from "../../hooks/use-filter-options.js";

import { workspaceRequest } from "../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";
import { useProjectStatusOptions } from "./use-project-status-options.js";
import { projectLabelChoicesQuery } from "./project-labels";
import type {
  DataFilterField,
  DataFilterValue,
} from "@/components/thread-ui/data-filter/index.js";

export function ProjectListFilters({
  value,
  onChange,
  includeArchived,
  loading: listLoading,
}: {
  value: DataFilterValue;
  onChange: (value: DataFilterValue) => void;
  includeArchived: boolean;
  loading: boolean;
}) {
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
  return (
    <>
      <DataFilter
        filters={fields}
        sort={sort}
        search={{
          "aria-label": t("list.search"),
          placeholder: t("list.search"),
          maxLength: 240,
        }}
        value={value}
        onChange={onChange}
        loading={listLoading}
      />
      {(value.query || Object.keys(value.filter).length > 0) && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onChange({ ...value, query: "", filter: {} })}
        >
          {t("common:action.clear_filters")}
        </Button>
      )}
      {(error || moreFailed) && <p role="alert">{t("label:load_failed")}</p>}
      {statuses.error && <p role="alert">{t("status_settings.load_failed")}</p>}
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
  );
}
