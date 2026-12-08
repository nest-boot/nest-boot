import { useMutation, useQuery } from "@apollo/client/react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Link } from "@/components/link";
import { Button } from "@/components/thread-ui/button";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { Input } from "@/components/thread-ui/input";
import { Select } from "@/components/thread-ui/select";
import { FieldSet } from "@/components/ui/field";
import { graphql } from "@/gql";
import { ConnectionNavigation } from "../../../components/connection-navigation";
import { CustomFieldInputs } from "../../../components/custom-field-inputs";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context";
import { useCustomFieldForm } from "../../../hooks/use-custom-field-form";
import { useIssueStateName } from "../../components/use-issue-state-name";
import type { MoveIssueInput } from "@/gql/graphql";

const subIssuesQuery = graphql(`
  query IssueSubIssues($issueId: ID!, $after: String) {
    issue(id: $issueId) {
      id
      summaryChildren: children(first: 100) {
        edges {
          node {
            id
            state {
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
            state {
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

const workspaceStatesForSubIssueQuery = graphql(`
  query SubIssueWorkspaceStates {
    selectedWorkspace {
      id
      states(first: 100) {
        edges {
          node {
            id
            type
            name
          }
        }
      }
    }
  }
`);

const createSubIssueMutation = graphql(`
  mutation CreateSubIssue($input: CreateIssueInput!) {
    createIssue(input: $input) {
      id
    }
  }
`);

const unlinkSubIssueMutation = graphql(`
  mutation UnlinkSubIssue($id: ID!, $input: UpdateIssueInput!) {
    updateIssue(id: $id, input: $input) {
      id
    }
  }
`);

const moveSubIssueMutation = graphql(`
  mutation MoveSubIssue($id: ID!, $input: MoveIssueInput!) {
    moveSubIssue(id: $id, input: $input) {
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
  const { t } = useTranslation(["issue", "common"]);
  const stateName = useIssueStateName();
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
  const [unlink, { loading: unlinking }] = useMutation(unlinkSubIssueMutation, {
    context,
  });
  const [moveSubIssue] = useMutation(moveSubIssueMutation, { context });

  const page = data?.issue.children;
  const summaryEdges = data?.issue.summaryChildren.edges;
  const totalCount = summaryEdges?.length ?? 0;
  const completedCount =
    summaryEdges?.filter(({ node }) => node.state.type === "COMPLETED")
      .length ?? 0;
  const actionPending = unlinking || reordering;

  async function removeSubIssue(subIssueId: string) {
    setActionFailed(false);
    try {
      await unlink({
        variables: { id: subIssueId, input: { parentId: null } },
      });
      await Promise.all([refetch(), onChanged()]);
    } catch {
      setActionFailed(true);
    }
  }

  async function reorderSubIssue(subIssueId: string, input: MoveIssueInput) {
    setReordering(true);
    setActionFailed(false);
    try {
      await moveSubIssue({ variables: { id: subIssueId, input } });
      await refetch();
    } catch {
      setActionFailed(true);
    } finally {
      setReordering(false);
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 className="font-medium">{t("sub_issues")}</h2>
          {totalCount > 0 && (
            <span className="text-muted-foreground text-sm">
              {t("sub_issue_progress", {
                completed: completedCount,
                total: totalCount,
              })}
            </span>
          )}
        </div>
        {canCreate && !adding && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            {t("add_sub_issue")}
          </Button>
        )}
      </div>
      {loading && <p role="status">{t("loading")}</p>}
      {error && <p role="alert">{t("load_failed")}</p>}
      {actionFailed && <p role="alert">{t("sub_issue_save_failed")}</p>}
      {adding && (
        <SubIssueCreator
          key={revision}
          parentId={issueId}
          onCancel={() => setAdding(false)}
          onCreated={async () => {
            setRevision((previous) => previous + 1);
            setAdding(false);
            await Promise.all([refetch(), onChanged()]);
          }}
        />
      )}
      {page && (
        <>
          {page.edges.length === 0 && cursors.length === 1 ? (
            <p className="text-muted-foreground text-sm">
              {t("no_sub_issues")}
            </p>
          ) : (
            <ul className="divide-y rounded-md border">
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
                      event.dataTransfer.dropEffect = "move";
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
                    const row = event.currentTarget.getBoundingClientRect();
                    const before = event.clientY < row.top + row.height / 2;
                    setDraggingSubIssue(undefined);
                    void reorderSubIssue(
                      draggingSubIssue,
                      before ? { beforeId: node.id } : { afterId: node.id },
                    );
                  }}
                >
                  {editable && page.edges.length > 1 && (
                    <span
                      draggable={!actionPending}
                      className="cursor-grab active:cursor-grabbing"
                      title={t("drag_issue_to_reorder")}
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", node.id);
                        setDraggingSubIssue(node.id);
                      }}
                      onDragEnd={() => setDraggingSubIssue(undefined)}
                    >
                      <GripVertical
                        className="text-muted-foreground size-4"
                        aria-hidden
                      />
                    </span>
                  )}
                  <span className="text-muted-foreground">#{node.number}</span>
                  <Link
                    className="min-w-0 flex-1 wrap-break-word hover:underline"
                    to="/workspaces/$workspaceSlug/issues/$issueId"
                    params={{
                      workspaceSlug: workspace.slug,
                      issueId: node.id,
                    }}
                  >
                    {node.title}
                  </Link>
                  <span className="text-muted-foreground">
                    {stateName(node.state)}
                  </span>
                  {editable && page.edges.length > 1 && (
                    <div className="flex">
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
                      {t("remove_sub_issue")}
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
    </section>
  );
}

function SubIssueCreator({
  parentId,
  onCreated,
  onCancel,
}: {
  parentId: string;
  onCreated: () => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useTranslation(["issue", "common"]);
  const stateName = useIssueStateName();
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const fields = useCustomFieldForm(workspace.slug, "ISSUE", false);
  const { pending, failed, submit } = useFormRequest();
  const [create] = useMutation(createSubIssueMutation, { context });
  const workspaceStates = useQuery(workspaceStatesForSubIssueQuery, {
    context,
    fetchPolicy: "no-cache",
  });
  const states =
    workspaceStates.data?.selectedWorkspace?.states.edges.map(
      ({ node }) => node,
    ) ?? [];
  const stateOptions = states.map((state) => ({
    value: state.id,
    label: stateName(state),
  }));
  const defaultStateId =
    states.find(({ type }) => type === "UNSTARTED")?.id ??
    stateOptions[0]?.value;

  return (
    <form
      className="rounded-md border p-3"
      onSubmit={(event) => {
        if (!fields.ready) {
          event.preventDefault();
          return;
        }
        void submit(event, async (values) => {
          const customFields = fields.validateAndCollectValues(values);
          if (!customFields) return;
          await create({
            variables: {
              input: {
                title: formValue(values, "title"),
                stateId: formValue(values, "stateId"),
                parentId,
                priority: 0,
                customFields,
              },
            },
          });
          await onCreated();
        });
      }}
    >
      <FieldSet disabled={pending || workspaceStates.loading}>
        <FormLayout>
          <FormLayoutItem>
            <Input
              label={t("sub_issue_title")}
              name="title"
              required
              maxLength={240}
            />
          </FormLayoutItem>
          {stateOptions.length > 0 && (
            <FormLayoutItem>
              <Select<string>
                label={t("status")}
                name="stateId"
                defaultValue={defaultStateId}
                items={stateOptions}
              />
            </FormLayoutItem>
          )}
          <CustomFieldInputs fields={fields} />
          {failed && (
            <FormLayoutItem>
              <p role="alert">{t("sub_issue_save_failed")}</p>
            </FormLayoutItem>
          )}
          <FormLayoutItem>
            <div className="flex gap-2">
              <Button
                type="submit"
                disabled={pending || stateOptions.length === 0 || !fields.ready}
              >
                {t("common:action.save")}
              </Button>
              <Button type="button" variant="outline" onClick={onCancel}>
                {t("common:action.cancel")}
              </Button>
            </div>
          </FormLayoutItem>
        </FormLayout>
      </FieldSet>
    </form>
  );
}
