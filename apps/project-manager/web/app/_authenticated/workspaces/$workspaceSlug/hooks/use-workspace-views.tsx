import { isEqual } from "lodash-es";
import { useApolloClient } from "@apollo/client/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { scopeFilters, viewScope } from "@/schemas/list-view-search.js";
import { Button } from "@/components/thread-ui/button/index.js";

import { useAbility } from "@/contexts/ability-context.js";
import { useAuthWorkspaceMemberContext } from "../contexts/auth-workspace-member-context.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { workspaceRequest } from "../components/workspace-form.js";
import {
  createView,
  deleteView,
  updateView,
  viewsQuery,
} from "../components/saved-view-operations.js";
import { viewDefinition, viewValue } from "../components/saved-view-value.js";
import type { ListResource } from "../components/saved-view-value.js";
import type {
  DataFilterProps,
  DataFilterValue,
  DataFilterView,
  DataFilterViewPreset,
} from "@/components/thread-ui/data-filter/index.js";
import type {
  WorkspaceCustomViewUpdateInput,
  WorkspaceListViewFragment,
} from "@/gql/graphql.js";

type Props = Pick<DataFilterProps, "filters" | "sort"> & {
  resource: ListResource;
  viewId: string;
  viewsDisabled?: boolean;
  presets?: (
    baseline: DataFilterValue,
  ) => [DataFilterViewPreset, ...Array<DataFilterViewPreset>];
  value: DataFilterValue;
  defaults: Array<string>;
  onChange: (value: DataFilterValue, viewId: string) => void;
};

export function useWorkspaceViews({
  resource,
  viewId,
  viewsDisabled,
  presets: suppliedPresets,
  onChange,
  defaults,
  ...props
}: Props) {
  const memberId = useAuthWorkspaceMemberContext().id;
  const { t } = useTranslation("common");
  const { slug } = useSelectedWorkspaceContext();
  const client = useApolloClient();
  const ability = useAbility();
  const canShare = ability.can("share", "WorkspaceCustomView");
  const [records, setRecords] = useState<Array<WorkspaceListViewFragment>>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const active = useRef(false);
  const context = workspaceRequest(slug);

  useEffect(() => {
    let cancelled = false;
    active.current = true;
    const loadPage = (after: string | null) =>
      client.query({
        query: viewsQuery,
        variables: { resourceType: resource, after },
        context: workspaceRequest(slug),
        fetchPolicy: "no-cache",
      });
    async function load() {
      const rows: Array<WorkspaceListViewFragment> = [];
      let after: string | null = null;
      do {
        const result = await loadPage(after);
        if (cancelled) return;
        const page = result.data?.workspaceCustomViews;
        if (!page || result.error) throw new Error("Could not load views");
        rows.push(...page.edges.map(({ node }) => node));
        after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
      } while (after);
      setRecords(rows);
    }
    void load().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
      active.current = false;
    };
  }, [attempt, client, resource, slug]);

  const baseline = viewValue(resource, undefined, defaults)!;
  const presets = suppliedPresets?.(baseline) ?? [
    { id: "active", name: t("saved_views.active"), value: baseline },
    {
      id: "archive",
      name: t("saved_views.archived"),
      value: { ...baseline, filter: scopeFilters.archive },
    },
    {
      id: "trash",
      name: t("trash.title"),
      value: { ...baseline, filter: scopeFilters.trash },
    },
  ];
  const current = props.value;
  function presetFilter(
    filter: DataFilterValue["filter"],
  ): DataFilterValue["filter"] {
    if (resource === "TRIAGE") return filter.snoozed ? { snoozed: true } : {};
    return scopeFilters[viewScope(filter)];
  }
  // The request scope also applies when it is implicit in an empty filter.
  function fixedFilters() {
    if (resource === "TRIAGE") {
      return [
        {
          label: t("saved_views.triage_queue"),
          value: current.filter.snoozed
            ? t("issue:triage.snoozed")
            : t("issue:triage.ready"),
        },
      ];
    }
    if (resource === "ISSUE" || resource === "PROJECT") {
      const scope = viewScope(current.filter);
      const preset = presets.find(({ id }) => id === scope);
      if (preset)
        return [{ label: t("saved_views.archive_status"), value: preset.name }];
    }
  }
  const retained =
    presets.find((preset) => preset.id === viewId)?.value.filter ??
    presetFilter(current.filter);
  const hasConditions =
    !!current.query.trim() || !isEqual(current.filter, retained);
  const items: Array<DataFilterView> = [];
  for (const record of records ?? []) {
    const { id, name, ownerId, shared } = record;
    const value = viewValue(resource, record.definition, defaults);
    const sort = props.sort;
    const supported =
      value &&
      Object.keys(value.filter).every(
        (key) =>
          Object.hasOwn(presetFilter(value.filter), key) ||
          props.filters.some((item) => item.field === key),
      ) &&
      (!value.orderBy ||
        (sort &&
          sort.options.some(
            (option) =>
              option.field === value.orderBy?.field &&
              option.direction === value.orderBy.direction,
          )));
    items.push({
      id,
      name,
      shared,
      value: value ?? baseline,
      disabled: !supported,
      readOnly: memberId !== ownerId || (shared && !canShare),
    });
  }
  async function update(input: WorkspaceCustomViewUpdateInput) {
    const { data, error } = await client.mutate({
      mutation: updateView,
      variables: { input },
      context,
      fetchPolicy: "no-cache",
    });
    const updated = data?.workspaceCustomViewUpdate;
    if (!updated || error) throw new Error("Could not update view");
    setRecords((rows) =>
      rows?.map((row) => (row.id === updated.id ? updated : row)),
    );
  }
  const views: NonNullable<DataFilterProps["views"]> = {
    presets,
    items,
    selectedId: viewId,
    fixedFilters: fixedFilters(),
    disabled: viewsDisabled || (!records && !failed),
    onClear: hasConditions
      ? (collapsed) =>
          onChange(
            { ...current, query: "", filter: { ...retained, ...collapsed } },
            viewId,
          )
      : undefined,
    maxNameLength: 255,
    onSelect: ({ id, value }) => onChange(value, id),
    onCreate: async (name, value) => {
      const { data, error } = await client.mutate({
        mutation: createView,
        variables: {
          input: {
            resourceType: resource,
            name,
            definition: viewDefinition(resource, value),
          },
        },
        context,
        fetchPolicy: "no-cache",
      });
      const created = data?.workspaceCustomViewCreate;
      if (!created || error) throw new Error("Could not create view");
      if (!active.current) return;
      setRecords((rows) => [...(rows ?? []), created]);
      onChange(value, created.id);
    },
    onUpdate: (id, value) =>
      update({ id, definition: viewDefinition(resource, value) }),
    onRename: (id, name) => update({ id, name }),
    onShare: canShare ? (id, shared) => update({ id, shared }) : undefined,
    onDelete: async (id) => {
      const { data, error } = await client.mutate({
        mutation: deleteView,
        variables: { id },
        context,
        fetchPolicy: "no-cache",
      });
      if (error || data?.workspaceCustomViewDelete !== id)
        throw new Error("Could not delete view");
      if (!active.current) return;
      setRecords((rows) => rows?.filter((row) => row.id !== id));
      if (id === viewId) onChange(presets[0].value, presets[0].id);
    },
  };
  const feedback = (
    <>
      {failed && (
        <div role="alert">
          {t("saved_views.load_failed")}{" "}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          >
            {t("action.retry")}
          </Button>
        </div>
      )}
      {records &&
        !presets.some((item) => item.id === viewId) &&
        !items.some((item) => item.id === viewId) && (
          <p role="status">{t("saved_views.unavailable")}</p>
        )}
      {items.some((item) => item.disabled) && (
        <p role="status">{t("saved_views.unsupported")}</p>
      )}
    </>
  );
  return { views, feedback, hasConditions };
}
