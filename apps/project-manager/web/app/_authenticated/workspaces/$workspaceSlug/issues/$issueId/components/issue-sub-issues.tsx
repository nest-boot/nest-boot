import { useMutation, useQuery } from "@apollo/client/react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

import { Link } from "@/components/link";
import { Button } from "@/components/thread-ui/button";
import { graphql } from "@/gql";
import { ConnectionNavigation } from "../../../components/connection-navigation";
import { workspaceRequest } from "../../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context";
import { useIssueStatusName } from "../../components/use-issue-status-name";
import { SubIssueCreator } from "./sub-issue-creator";
import type { IssueMoveInput } from "@/gql/graphql";

const subIssuesQuery = graphql(`
  query IssueSubIssues($issueId: ID!, $after: String) {
    issue(id: $issueId) {
      id
      summaryChildren: children(first: 100) {
        edges {
          node {
            id
            status {
              type
            }
          }
        }
      }
      children(first: 20, after: $after) {
        edges {
          node {
            id
            number
            title
            status {
              id
              name
              type
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`);

const subIssueUnlinkMutation = graphql(`
  mutation SubIssueUnlink($id: ID!, $input: IssueUpdateInput!) {
    issueUpdate(id: $id, input: $input) {
      id
    }
  }
`);

const subIssueMoveMutation = graphql(`
  mutation SubIssueMove($id: ID!, $input: IssueMoveInput!) {
    subIssueMove(id: $id, input: $input) {
      id
    }
  }
`);

export function IssueSubIssues({
  issueId,
  editable,
  canCreate,
  onChanged,
}: {
  issueId: string;
  editable: boolean;
  canCreate: boolean;
  onChanged: () => Promise<void>;
}) {
  const { t } = useTranslation("issue");
  const statusName = useIssueStatusName();
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [adding, setAdding] = useState(false);
  const [revision, setRevision] = useState(0);
  const [draggingSubIssue, setDraggingSubIssue] = useState<string>();
  const [reordering, setReordering] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);

  const { data, loading, error, refetch } = useQuery(subIssuesQuery, {
    variables: { issueId, after: cursors.at(-1) },
    context,
    fetchPolicy: "no-cache",
  });
  const [subIssueUnlink, { loading: unlinking }] = useMutation(
    subIssueUnlinkMutation,
    {
      context,
    },
  );
  const [subIssueMove] = useMutation(subIssueMoveMutation, { context });

  const page = data?.issue.children;
  const summaryEdges = data?.issue.summaryChildren.edges;
  const totalCount = summaryEdges?.length ?? 0;
  const completedCount =
    summaryEdges?.filter(({ node }) => node.status.type === "COMPLETED")
      .length ?? 0;
  const actionPending = unlinking || reordering;

  async function removeSubIssue(subIssueId: string) {
    setActionFailed(false);
    try {
      await subIssueUnlink({
        variables: { id: subIssueId, input: { parentId: null } },
      });
      await refreshAfterMutation(() => Promise.all([refetch(), onChanged()]));
    } catch {
      setActionFailed(true);
    }
  }

  async function reorderSubIssue(subIssueId: string, input: IssueMoveInput) {
    setReordering(true);
    setActionFailed(false);
    try {
      await subIssueMove({ variables: { id: subIssueId, input } });
      await refreshAfterMutation(refetch);
    } catch {
      setActionFailed(true);
    } finally {
      setReordering(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("sub_issue.title")}</h2>
        </CardTitle>
        {totalCount > 0 && (
          <CardDescription>
            {t("sub_issue.progress", {
              completed: completedCount,
              total: totalCount,
            })}
          </CardDescription>
        )}

        {canCreate && !adding && (
          <CardAction>
            <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
              {t("sub_issue.add")}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {loading && <p role="status">{t("common:query.loading")}</p>}
          {error && <p role="alert">{t("load_failed")}</p>}
          {actionFailed && <p role="alert">{t("sub_issue.save_failed")}</p>}
          {adding && (
            <SubIssueCreator
              key={revision}
              parentId={issueId}
              onCancel={() => setAdding(false)}
              onCreated={async () => {
                setRevision((previous) => previous + 1);
                setAdding(false);
                await refreshAfterMutation(() =>
                  Promise.all([refetch(), onChanged()]),
                );
              }}
            />
          )}
          {page && (
            <>
              {page.edges.length === 0 && cursors.length === 1 ? (
                <p className="text-muted-foreground text-sm">
                  {t("sub_issue.empty")}
                </p>
              ) : (
                <ul className="divide-y">
                  {page.edges.map(({ node }, index) => (
                    <li
                      key={node.id}
                      className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 text-sm"
                      onDragOver={(event) => {
                        if (
                          editable &&
                          !actionPending &&
                          draggingSubIssue &&
                          draggingSubIssue !== node.id
                        ) {
                          event.preventDefault();
                        }
                      }}
                      onDrop={(event) => {
                        if (
                          !editable ||
                          actionPending ||
                          !draggingSubIssue ||
                          draggingSubIssue === node.id
                        ) {
                          return;
                        }
                        event.preventDefault();
                        const rect =
                          event.currentTarget.getBoundingClientRect();
                        const placeBefore =
                          event.clientY < rect.top + rect.height / 2;
                        setDraggingSubIssue(undefined);
                        void reorderSubIssue(
                          draggingSubIssue,
                          placeBefore
                            ? { beforeId: node.id }
                            : { afterId: node.id },
                        );
                      }}
                    >
                      {editable && (
                        <span
                          draggable={!actionPending}
                          title={t("drag_issue_to_reorder")}
                          className="text-muted-foreground cursor-grab active:cursor-grabbing"
                          onDragStart={(event) => {
                            event.dataTransfer.effectAllowed = "move";
                            event.dataTransfer.setData("text/plain", node.id);
                            setDraggingSubIssue(node.id);
                          }}
                          onDragEnd={() => setDraggingSubIssue(undefined)}
                        >
                          <GripVertical className="size-4" aria-hidden />
                        </span>
                      )}
                      <span className="text-muted-foreground">
                        #{node.number}
                      </span>
                      <Link
                        className="min-w-0 flex-1 truncate font-medium hover:underline"
                        to="/workspaces/$workspaceSlug/issues/$issueId"
                        params={{
                          workspaceSlug: workspace.slug,
                          issueId: node.id,
                        }}
                      >
                        {node.title}
                      </Link>
                      <span className="text-muted-foreground text-xs">
                        {statusName(node.status)}
                      </span>
                      {editable && page.edges.length > 1 && (
                        <div className="flex items-center gap-1">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            disabled={actionPending || index === 0}
                            aria-label={t("move_issue_up", {
                              identifier: `#${node.number}`,
                            })}
                            onClick={() =>
                              void reorderSubIssue(node.id, {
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
                              actionPending || index === page.edges.length - 1
                            }
                            aria-label={t("move_issue_down", {
                              identifier: `#${node.number}`,
                            })}
                            onClick={() =>
                              void reorderSubIssue(node.id, {
                                afterId: page.edges[index + 1].node.id,
                              })
                            }
                          >
                            <ArrowDown aria-hidden />
                          </Button>
                        </div>
                      )}
                      {editable && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={actionPending}
                          onClick={() => void removeSubIssue(node.id)}
                        >
                          {t("sub_issue.remove")}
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
          )}
        </div>
      </CardContent>
    </Card>
  );
}
