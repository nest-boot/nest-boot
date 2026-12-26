import { getRouteApi } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context.js";
import { useStoredResourceSearch } from "@/hooks/use-resource-navigation.js";
import { Empty } from "@/components/thread-ui/empty/index.js";
import { ListReadError, QueryLoading } from "@/components/query-feedback.js";
import { ConnectionNavigation } from "@/app/_authenticated/workspaces/$workspaceSlug/components/connection-navigation.js";
import { getListSearch } from "@/lib/graphql-connection.js";
import { useListSort } from "@/hooks/use-list-sort.js";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import { Page } from "@/components/thread-ui/page/index.js";
import { issueSearchSchema } from "@/schemas/issue-search-schema.js";
import { Link } from "@/components/link.js";
import { alertDialog } from "@/components/thread-ui/alert-dialog/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import { Select } from "@/components/thread-ui/select/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { WorkspaceDate } from "../../components/workspace-date.js";
import { useWorkspaceToday } from "../../hooks/use-workspace-today.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { useEstimation } from "./use-estimation.js";
import { IssueListFilters } from "./issue-list-filters.js";
import { IssueEditor } from "./issue-editor.js";
import { useIssueList } from "./use-issue-list.js";
import type { IssueMoveInput } from "@/gql/graphql.js";
import type { IssueView, ListedIssue } from "./use-issue-list.js";

const route = getRouteApi("/_authenticated/workspaces/$workspaceSlug/issues/");
export function WorkspaceIssues() {
  const { t, i18n } = useTranslation("issue");
  const estimation = useEstimation();
  const today = useWorkspaceToday();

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

  function changeSearch(next: typeof search) {
    // A detail link can be followed before the router commits the new list.
    setSearch(next);
    void navigate({ replace: true, search: next });
  }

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
  const [draggingIssue, setDraggingIssue] = useState<string>();
  const [actionPending, setActionPending] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);

  const {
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
    editing === undefined &&
    canUpdate &&
    orderBy.field === "POSITION" &&
    orderBy.direction === "ASC" &&
    view === "ACTIVE";
  const viewOptions = [
    { value: "ACTIVE", label: t("active_issues") },
    { value: "ARCHIVED", label: t("archived_issues") },
    { value: "DELETED", label: t("deleted_issues") },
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
      title: t("delete_issue_title", { identifier: `#${issue.number}` }),
      description: t("delete_issue_description"),
      variant: "destructive",
      confirmText: t("delete_issue"),
      cancelText: t("cancel"),
    });
    if (confirmed) {
      await runAction(() => issueDelete({ variables: { id: issue.id } }));
    }
  }

  return (
    <Page
      title={t("title")}
      primaryAction={
        view === "ACTIVE" && ability.can("create", "Issue")
          ? {
              label: t("new_issue"),
              disabled: busy || statusOptions.length === 0,
              onAction: () => setEditing(null),
            }
          : undefined
      }
    >
      <PageLayout>
        <PageLayoutSection>
          <section aria-label={t("title")} className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <Select<IssueView>
                label={t("issue_view")}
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
                });
              }}
            />
            {workspaceIssueStatuses.error && (
              <div role="alert" className="space-y-2">
                <p>{t("load_failed")}</p>
                <Button
                  variant="outline"
                  onClick={() =>
                    void workspaceIssueStatuses.refetch().catch(() => undefined)
                  }
                >
                  {t("retry")}
                </Button>
              </div>
            )}
            {count && (
              <p className="text-muted-foreground text-sm" aria-live="polite">
                {count.precision === "AT_LEAST"
                  ? t("result_count_at_least", { formatted: formattedCount })
                  : t("result_count", {
                      count: count.count,
                      formatted: formattedCount,
                    })}
              </p>
            )}
            {actionFailed && <p role="alert">{t("issue_action_failed")}</p>}
            {editing !== undefined && (
              <IssueEditor
                key={editing?.id ?? "new"}
                estimation={estimation}
                issue={editing}
                workspaceSelector={workspace.slug}
                statusOptions={statusOptions}
                defaultStatusId={defaultStatusId}
                onClose={() => setEditing(undefined)}
                onSaved={async () => {
                  setEditing(undefined);
                  await refreshAfterMutation(() =>
                    Promise.all([refetch(), refetchCount()]),
                  );
                }}
              />
            )}
            {loading ? (
              <QueryLoading />
            ) : error ? (
              <ListReadError error={error} retry={refetch} />
            ) : (
              page && (
                <>
                  {page.edges.length === 0 ? (
                    <Empty title={t("empty")} />
                  ) : (
                    <ul className="divide-y rounded-md border">
                      {page.edges.map(({ node }, index) => (
                        <li
                          key={node.id}
                          className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 text-sm"
                          onDragOver={(event) => {
                            if (
                              canReorder &&
                              !actionPending &&
                              draggingIssue &&
                              draggingIssue !== node.id
                            ) {
                              event.preventDefault();
                              event.dataTransfer.dropEffect = "move";
                            }
                          }}
                          onDrop={(event) => {
                            if (
                              !canReorder ||
                              actionPending ||
                              !draggingIssue ||
                              draggingIssue === node.id
                            ) {
                              return;
                            }
                            event.preventDefault();
                            const row =
                              event.currentTarget.getBoundingClientRect();
                            const before =
                              event.clientY < row.top + row.height / 2;
                            setDraggingIssue(undefined);
                            void reorderIssue(
                              draggingIssue,
                              before
                                ? { beforeId: node.id }
                                : { afterId: node.id },
                            );
                          }}
                        >
                          {canReorder && page.edges.length > 1 && (
                            <span
                              draggable={!actionPending}
                              className="cursor-grab active:cursor-grabbing"
                              title={t("drag_issue_to_reorder")}
                              onDragStart={(event) => {
                                event.dataTransfer.effectAllowed = "move";
                                event.dataTransfer.setData(
                                  "text/plain",
                                  node.id,
                                );
                                setDraggingIssue(node.id);
                              }}
                              onDragEnd={() => setDraggingIssue(undefined)}
                            >
                              <GripVertical
                                className="text-muted-foreground size-4"
                                aria-hidden
                              />
                            </span>
                          )}
                          <span className="text-muted-foreground">
                            #{node.number}
                          </span>
                          <Link
                            className="min-w-0 flex-[1_1_14rem] wrap-break-word hover:underline"
                            to="/workspaces/$workspaceSlug/issues/$issueId"
                            params={{
                              workspaceSlug: workspace.slug,
                              issueId: node.id,
                            }}
                          >
                            {node.title}
                          </Link>
                          <span className="text-muted-foreground">
                            {statusName(node.status)}
                          </span>
                          {estimation.enabled && node.estimate != null && (
                            <span className="text-muted-foreground">
                              {estimation.label(node.estimate)}
                            </span>
                          )}
                          {node.parent && (
                            <Link
                              className="text-muted-foreground text-xs underline"
                              to="/workspaces/$workspaceSlug/issues/$issueId"
                              params={{
                                workspaceSlug: workspace.slug,
                                issueId: node.parent.id,
                              }}
                            >
                              {t("parent_badge", {
                                identifier: `#${node.parent.number}`,
                              })}
                            </Link>
                          )}
                          {node.cycle && (
                            <span className="text-muted-foreground">
                              {t("cycle:number", { number: node.cycle.number })}
                            </span>
                          )}
                          {node.assignee && <span>{node.assignee.name}</span>}
                          {node.dueDate && (
                            <WorkspaceDate
                              value={node.dueDate}
                              overdue={
                                view === "ACTIVE" &&
                                node.dueDate < today &&
                                ![
                                  "CANCELED",
                                  "COMPLETED",
                                  "DUPLICATE",
                                ].includes(node.status.type)
                              }
                            />
                          )}
                          {node.project && (
                            <Link
                              className="text-sm underline"
                              to="/workspaces/$workspaceSlug/projects/$projectId"
                              params={{
                                workspaceSlug: workspace.slug,
                                projectId: node.project.id,
                              }}
                            >
                              {node.project.name}
                            </Link>
                          )}
                          {canReorder && page.edges.length > 1 && (
                            <div className="flex">
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                disabled={actionPending || index === 0}
                                aria-label={t("move_issue_up", {
                                  identifier: `#${node.number}`,
                                })}
                                onClick={() =>
                                  void reorderIssue(node.id, {
                                    beforeId: page.edges[index - 1].node.id,
                                  })
                                }
                              >
                                <ArrowUp aria-hidden />
                              </Button>
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                disabled={
                                  actionPending ||
                                  index === page.edges.length - 1
                                }
                                aria-label={t("move_issue_down", {
                                  identifier: `#${node.number}`,
                                })}
                                onClick={() =>
                                  void reorderIssue(node.id, {
                                    afterId: page.edges[index + 1].node.id,
                                  })
                                }
                              >
                                <ArrowDown aria-hidden />
                              </Button>
                            </div>
                          )}
                          {view === "ACTIVE" &&
                            canUpdate &&
                            statusOptions.length > 0 && (
                              <Button
                                variant="ghost"
                                disabled={busy}
                                onClick={() => setEditing(node)}
                                aria-label={t("edit_named_issue", {
                                  identifier: `#${node.number}`,
                                })}
                              >
                                {t("edit")}
                              </Button>
                            )}
                          {view === "ACTIVE" && canUpdate && (
                            <Button
                              variant="ghost"
                              disabled={busy}
                              onClick={() =>
                                void runAction(() =>
                                  issueArchive({ variables: { id: node.id } }),
                                )
                              }
                            >
                              {t("archive_issue")}
                            </Button>
                          )}
                          {view !== "ACTIVE" && canUpdate && (
                            <Button
                              variant="ghost"
                              disabled={busy}
                              onClick={() =>
                                void runAction(() =>
                                  issueUnarchive({
                                    variables: { id: node.id },
                                  }),
                                )
                              }
                            >
                              {t("restore_issue")}
                            </Button>
                          )}
                          {view !== "DELETED" && canDelete && (
                            <Button
                              variant="ghost"
                              disabled={busy}
                              onClick={() => void confirmDelete(node)}
                            >
                              {t("delete_issue")}
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  <ConnectionNavigation
                    cursors={cursors}
                    setCursors={setCursors}
                    pageInfo={page.pageInfo}
                  />
                </>
              )
            )}
          </section>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
