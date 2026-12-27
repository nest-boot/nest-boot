import { getRouteApi } from "@tanstack/react-router";
import { Archive, ArchiveRestore, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context.js";
import { useStoredResourceSearch } from "@/hooks/use-resource-navigation.js";
import { ListReadError, QueryLoading } from "@/components/query-feedback.js";
import { connectionPagination } from "@/app/_authenticated/workspaces/$workspaceSlug/components/connection-navigation.js";
import { toast } from "@/components/thread-ui/toast/index.js";
import { getListSearch, hasListFilters } from "@/lib/graphql-connection.js";
import { useListSort } from "@/hooks/use-list-sort.js";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import { Page } from "@/components/thread-ui/page/index.js";
import { issueSearchSchema } from "@/schemas/issue-search-schema.js";
import { alertDialog } from "@/components/thread-ui/alert-dialog/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import { Select } from "@/components/thread-ui/select/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import {
  GroupContinuation,
  LabelSections,
  useLabelView,
} from "../../components/label-view.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { IssueTable } from "./issue-table.js";
import { useEstimation } from "./use-estimation.js";
import { IssueListFilters } from "./issue-list-filters.js";
import { IssueEditor } from "./issue-editor.js";
import { useIssueList } from "./use-issue-list.js";
import type {
  DataTableRow,
  DataTableRowActionProps,
} from "@/components/thread-ui/data-table/index.js";
import type { IssueMoveInput } from "@/gql/graphql.js";
import type { IssueView, ListedIssue } from "./use-issue-list.js";

const route = getRouteApi("/_authenticated/workspaces/$workspaceSlug/issues/");
export function WorkspaceIssues() {
  const { t, i18n } = useTranslation("issue");
  const estimation = useEstimation();

  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const [editing, setEditing] = useState<ListedIssue | null>();
  const [cursors, setCursors] = useState<Array<string | null>>([null]);

  const search = route.useSearch();
  const navigate = route.useNavigate();
  const { setSearch } = useStoredResourceSearch({
    key: [useAuthUserContext().id, workspace.id, "issues"],
    searchSchema: issueSearchSchema,
    search,
  });

  const labelView = useLabelView("IssueLabel", search, (next) => {
    setCursors([null]);
    changeSearch({ ...search, ...next });
  });
  function changeSearch(next: typeof search) {
    // A detail link can be followed before the router commits the new list.
    setSearch(next);
    void navigate({ replace: true, search: next });
  }

  const filtered = hasListFilters(search);
  const view = search.view ?? "ACTIVE";
  const orderBy =
    search.orderBy.field === "ESTIMATE" && !estimation.enabled
      ? ({ field: "NUMBER", direction: "DESC" } as const)
      : search.orderBy;
  const sort = useListSort([
    "NUMBER",
    "POSITION",
    "PRIORITY",
    ...(estimation.enabled ? ["ESTIMATE" as const] : []),
    "DUE_DATE",
    "UPDATED_AT",
    "CREATED_AT",
  ]);
  const [actionPending, setActionPending] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);

  const {
    appendGroupPage,
    issueArchive,
    issueUnarchive,
    issueMove,
    issueDelete,
    statusName,
    page,
    loading,
    error,
    refetch,
    count,
    refetchCount,
    workspaceIssueStatuses,
    statusOptions,
    defaultStatusId,
  } = useIssueList({
    workspaceSelector: workspace.slug,
    view,
    search: { ...search, orderBy },
    after: cursors.at(-1),
  });
  const formattedCount =
    count && new Intl.NumberFormat(i18n.resolvedLanguage).format(count.count);
  const canUpdate = ability.can("update", "Issue");
  const canDelete = ability.can("delete", "Issue");
  const busy = editing !== undefined || actionPending;
  const canReorder =
    canUpdate &&
    orderBy.field === "POSITION" &&
    orderBy.direction === "ASC" &&
    view === "ACTIVE";
  const viewOptions = [
    { value: "ACTIVE", label: t("list.active") },
    { value: "ARCHIVED", label: t("list.archived") },
    { value: "DELETED", label: t("common:trash.title") },
  ] satisfies Array<{ value: IssueView; label: string }>;

  async function runAction(action: () => Promise<unknown>) {
    setActionPending(true);
    setActionFailed(false);
    try {
      await action();
      setEditing(undefined);
      setCursors([null]);
      await refreshAfterMutation(() =>
        Promise.all([refetch({ after: null }), refetchCount()]),
      );
    } catch {
      setActionFailed(true);
    } finally {
      setActionPending(false);
    }
  }

  async function reorderIssue(id: string, input: IssueMoveInput) {
    setActionPending(true);
    setActionFailed(false);
    try {
      await issueMove({ variables: { id, input } });
      await refreshAfterMutation(refetch);
    } catch {
      setActionFailed(true);
    } finally {
      setActionPending(false);
    }
  }

  async function confirmDelete(issue: ListedIssue) {
    const confirmed = await alertDialog({
      title: t("trash.confirm_title", { identifier: `#${issue.number}` }),
      description: t("trash.description"),
      variant: "destructive",
      confirmText: t("common:trash.move"),
      cancelText: t("common:action.cancel"),
    });
    if (confirmed) {
      await runAction(() => issueDelete({ variables: { id: issue.id } }));
    }
  }

  function actions({ original: issue }: DataTableRow<ListedIssue>) {
    const items: Array<DataTableRowActionProps<ListedIssue>> = [];
    const variables = { id: issue.id };
    if (view === "ACTIVE" && canUpdate && statusOptions.length) {
      items.push({
        label: t("edit_named", { identifier: `#${issue.number}` }),
        icon: <Pencil />,
        disabled: busy,
        onClick: () => setEditing(issue),
      });
    }
    if (canUpdate) {
      const active = view === "ACTIVE";
      items.push({
        label: active ? t("common:action.archive") : t("common:action.restore"),
        icon: active ? <Archive /> : <ArchiveRestore />,
        disabled: busy,
        onClick: () =>
          runAction(() =>
            active
              ? issueArchive({ variables })
              : issueUnarchive({ variables }),
          ),
      });
    }
    if (view !== "DELETED" && canDelete) {
      items.push({
        label: t("common:trash.move"),
        icon: <Trash2 />,
        disabled: busy,
        onClick: () => confirmDelete(issue),
      });
    }
    return items;
  }

  return (
    <Page
      variant="full"
      title={t("title")}
      primaryAction={
        view === "ACTIVE" &&
        ability.can("create", "Issue") &&
        editing === undefined
          ? {
              label: t("common:action.create"),
              disabled: actionPending || statusOptions.length === 0,
              onAction: () => setEditing(null),
            }
          : undefined
      }
    >
      <PageLayout>
        <PageLayoutSection>
          {editing !== undefined && (
            <IssueEditor
              key={editing?.id ?? "new"}
              estimation={estimation}
              issue={editing}
              workspaceSelector={workspace.slug}
              statusOptions={statusOptions}
              defaultStatusId={defaultStatusId}
              onClose={() => setEditing(undefined)}
              onSaved={async (createdId) => {
                setEditing(undefined);
                if (createdId && (filtered || cursors.length > 1)) {
                  const notice = toast.add({
                    type: "success",
                    title: t("created"),
                    actionProps: {
                      children: t("view_issue"),
                      onClick: () => {
                        toast.close(notice);
                        void navigate({
                          to: "/workspaces/$workspaceSlug/issues/$issueId",
                          params: {
                            workspaceSlug: workspace.slug,
                            issueId: createdId,
                          },
                        });
                      },
                    },
                  });
                }
                await refreshAfterMutation(() =>
                  Promise.all([refetch(), refetchCount()]),
                );
              }}
            />
          )}
          <Card>
            <CardContent>
              <section aria-label={t("title")} className="space-y-3">
                <div className="flex flex-wrap items-end gap-3">
                  <Select<IssueView>
                    label={t("list.view")}
                    className="w-auto min-w-40"
                    items={viewOptions}
                    value={view}
                    disabled={busy}
                    onValueChange={(value) => {
                      if (value && value !== view) {
                        changeSearch({ ...search, view: value });
                        setCursors([null]);
                        setEditing(undefined);
                        setActionFailed(false);
                      }
                    }}
                  />
                  {labelView.controls}
                </div>
                <IssueListFilters
                  sort={sort}
                  loading={loading}
                  value={{
                    orderBy,
                    query: search.query ?? "",
                    filter: search.filter ?? {},
                  }}
                  statusOptions={statusOptions}
                  onChange={(value) => {
                    setCursors([null]);
                    changeSearch({
                      ...getListSearch(issueSearchSchema, value),
                      view: search.view,
                      labelColumn: search.labelColumn,
                      groupByLabel: search.groupByLabel,
                    });
                  }}
                />
                {workspaceIssueStatuses.error && (
                  <div role="alert" className="space-y-2">
                    <p>{t("load_failed")}</p>
                    <Button
                      variant="outline"
                      onClick={() =>
                        void workspaceIssueStatuses
                          .refetch()
                          .catch(() => undefined)
                      }
                    >
                      {t("common:action.retry")}
                    </Button>
                  </div>
                )}
                {count && (
                  <p
                    className="text-muted-foreground text-sm"
                    aria-live="polite"
                  >
                    {count.precision === "AT_LEAST"
                      ? t("list.result_count_at_least", {
                          formatted: formattedCount,
                        })
                      : t("list.result_count", {
                          count: count.count,
                          formatted: formattedCount,
                        })}
                  </p>
                )}
                {actionFailed && <p role="alert">{t("action_failed")}</p>}
                {loading ? (
                  <QueryLoading />
                ) : error ? (
                  <ListReadError error={error} retry={refetch} />
                ) : (
                  page && (
                    <>
                      <LabelSections
                        group={labelView.group}
                        items={page.edges.map(({ node }) => node)}
                      >
                        {(rows) => (
                          <IssueTable
                            filtered={filtered}
                            issues={rows}
                            column={labelView.column}
                            active={view === "ACTIVE"}
                            busy={busy}
                            estimation={estimation}
                            statusName={statusName}
                            onMove={
                              !labelView.group &&
                              canReorder &&
                              page.edges.length > 1
                                ? reorderIssue
                                : undefined
                            }
                            rowActions={
                              canUpdate || (view !== "DELETED" && canDelete)
                                ? actions
                                : undefined
                            }
                            pagination={
                              labelView.group
                                ? undefined
                                : connectionPagination({
                                    cursors,
                                    setCursors,
                                    pageInfo: page.pageInfo,
                                  })
                            }
                          />
                        )}
                      </LabelSections>
                      {labelView.group && (
                        <GroupContinuation
                          page={page.pageInfo}
                          load={appendGroupPage}
                        />
                      )}
                    </>
                  )
                )}
              </section>
            </CardContent>
          </Card>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
