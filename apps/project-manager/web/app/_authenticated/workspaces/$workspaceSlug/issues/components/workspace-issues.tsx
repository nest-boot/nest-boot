import { Archive, ArchiveRestore, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DataFilter } from "@/components/thread-ui/data-filter/index.js";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import {
  ListEmpty,
  ListReadError,
  QueryLoading,
} from "@/components/query-feedback.js";
import { toast } from "@/components/thread-ui/toast/index.js";
import { useListSort } from "@/hooks/use-list-sort.js";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import { Page } from "@/components/thread-ui/page/index.js";
import { alertDialog } from "@/components/thread-ui/alert-dialog/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import { DataTable } from "@/components/thread-ui/data-table/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { useWorkspaceDataView } from "../../hooks/use-workspace-data-view.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { useIssueListFilters } from "./use-issue-list-filters.js";
import { useIssueColumns } from "./use-issue-columns.js";
import { useEstimation } from "./use-estimation.js";
import { IssueEditor } from "./issue-editor.js";
import { useIssueList } from "./use-issue-list.js";
import type {
  DataTableRow,
  DataTableRowActionProps,
} from "@/components/thread-ui/data-table/index.js";
import type { ListedIssue } from "./use-issue-list.js";
import type { Route } from "../page.js";

export function WorkspaceIssues({ route }: { route: typeof Route }) {
  const { t } = useTranslation("issue");
  const estimation = useEstimation();

  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const [editing, setEditing] = useState<ListedIssue | null>();

  const navigate = route.useNavigate();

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
    issueArchive,
    issueUnarchive,
    issueDelete,
    statusName,
    issuesQuery,
    issuesCountQuery,
    workspaceIssueStatuses,
    statusOptions,
    defaultStatusId,
  } = useIssueList(workspace.slug);
  const fields = useIssueListFilters(statusOptions);
  const withCycles = ability.can("read", "Cycle");
  const busy = editing !== undefined || actionPending;
  const list = useWorkspaceDataView({
    resource: "ISSUE",
    route,
    onSearchChange: () => setActionFailed(false),
    viewsDisabled: busy,
    filters: fields.filters,
    search: fields.search,
    sort,
    getColumns: useIssueColumns(estimation, statusName),
    normalizeOrder: (order) =>
      order.field === "ESTIMATE" && !estimation.enabled
        ? ({ field: "NUMBER", direction: "DESC" } as const)
        : order,
    requestKey: withCycles,
    async request(client, params) {
      const { data, error } = await client.query({
        query: issuesQuery,
        ...params,
        variables: { ...params.variables, withCycles },
      });
      if (!data) throw error ?? new Error("Missing issues response");
      return data.issues;
    },
    async requestCount(client, params) {
      const { data, error } = await client.query({
        query: issuesCountQuery,
        ...params,
      });
      if (!data) throw error ?? new Error("Missing issuesCount response");
      return data.issuesCount;
    },
  });
  const { scope, filtered, loading, error, pagination } = list;

  const canUpdate = ability.can("update", "Issue");
  const canDelete = ability.can("delete", "Issue");

  async function runAction(action: () => Promise<unknown>) {
    setActionPending(true);
    setActionFailed(false);
    try {
      await action();
      setEditing(undefined);
      await refreshAfterMutation(() => list.refresh({ firstPage: true }));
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
    if (scope === "active" && canUpdate && statusOptions.length) {
      items.push({
        label: t("common:action.edit"),
        icon: <Pencil />,
        disabled: busy,
        onClick: () => setEditing(issue),
      });
    }
    if (canUpdate) {
      const active = scope === "active";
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
    if (scope !== "trash" && canDelete) {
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
        scope === "active" &&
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
                if (createdId && (filtered || pagination?.hasPreviousPage)) {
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
                await refreshAfterMutation(list.refresh);
              }}
            />
          )}
          <Card>
            <CardContent>
              <section aria-label={t("title")} className="space-y-3">
                <div className="space-y-2">
                  <DataFilter {...list.filterProps} />
                  {list.feedback}
                  {fields.feedback}
                </div>
                {list.labelError && <p role="alert">{list.labelError}</p>}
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
                {actionFailed && <p role="alert">{t("action_failed")}</p>}
                {loading ? (
                  <QueryLoading />
                ) : error ? (
                  <ListReadError error={error} retry={list.retry} />
                ) : (
                  <DataTable
                    {...list.tableProps}
                    empty={<ListEmpty filtered={filtered} title={t("empty")} />}
                    rowActions={
                      canUpdate || (scope !== "trash" && canDelete)
                        ? actions
                        : undefined
                    }
                  />
                )}
              </section>
            </CardContent>
          </Card>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
