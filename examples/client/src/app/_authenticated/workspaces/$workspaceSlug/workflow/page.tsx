import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { GripVertical } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { Page } from "@/components/thread-ui/page";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { Select } from "@/components/thread-ui/select";
import { Textarea } from "@/components/thread-ui/textarea";
import { FieldSet } from "@/components/ui/field";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { WorkflowStateType } from "@/gql/graphql";
import { createAbilitySubject } from "@/lib/ability";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import type { MoveWorkflowStateInput } from "@/gql/graphql";

const workflowQuery = graphql(`
  query WorkspaceWorkflow {
    selectedWorkspace {
      id
      states(first: 50) {
        edges {
          node {
            id
            name
            color
            description
            type
          }
        }
      }
    }
  }
`);

const createState = graphql(`
  mutation CreateWorkflowState($input: CreateWorkflowStateInput!) {
    createWorkflowState(input: $input) {
      id
    }
  }
`);

const updateState = graphql(`
  mutation UpdateWorkflowState($id: ID!, $input: UpdateWorkflowStateInput!) {
    updateWorkflowState(id: $id, input: $input) {
      id
    }
  }
`);

const moveState = graphql(`
  mutation MoveWorkflowState($id: ID!, $input: MoveWorkflowStateInput!) {
    moveWorkflowState(id: $id, input: $input) {
      id
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/workflow/",
)({
  component: WorkflowPage,
});

function WorkflowPage() {
  const { t } = useTranslation("issue");
  const ability = useAbility();
  const workspace = useSelectedWorkspaceContext();

  return (
    <Page title={t("workflow.title")}>
      <PageLayout>
        <PageLayoutSection>
          {ability.can("read", "WorkflowState") ? (
            <WorkspaceWorkflow
              key={workspace.id}
              canEdit={ability.can(
                "update",
                createAbilitySubject("Workspace", workspace),
              )}
            />
          ) : (
            <p>{t("workflow.read_denied")}</p>
          )}
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}

function WorkspaceWorkflow({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation(["issue", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const { data, error, loading, refetch } = useQuery(workflowQuery, {
    context,
    fetchPolicy: "no-cache",
  });
  const [create] = useMutation(createState, { context });
  const [update] = useMutation(updateState, { context });
  const [moveStatus] = useMutation(moveState, { context });
  const [editing, setEditing] = useState<string | null>();
  const [category, setCategory] = useState<WorkflowStateType>("UNSTARTED");
  const [moving, setMoving] = useState(false);
  const [dragging, setDragging] = useState<{
    id: string;
    type: WorkflowStateType;
  }>();
  const [reorderFailed, setReorderFailed] = useState(false);
  const { pending, failed, submit } = useFormRequest();
  const categories = [
    { value: WorkflowStateType.TRIAGE, label: t("status_triage") },
    { value: WorkflowStateType.BACKLOG, label: t("status_backlog") },
    { value: WorkflowStateType.UNSTARTED, label: t("status_todo") },
    { value: WorkflowStateType.STARTED, label: t("status_in_progress") },
    { value: WorkflowStateType.COMPLETED, label: t("status_done") },
    { value: WorkflowStateType.CANCELED, label: t("status_canceled") },
    { value: WorkflowStateType.DUPLICATE, label: t("status_duplicate") },
  ];
  const states =
    data?.selectedWorkspace?.states.edges.map(({ node }) => node) ?? [];
  const editedState = states.find((state) => state.id === editing);

  async function move(id: string, input: MoveWorkflowStateInput) {
    setMoving(true);
    setReorderFailed(false);
    try {
      await moveStatus({ variables: { id, input } });
      await refetch();
    } catch {
      setReorderFailed(true);
    } finally {
      setMoving(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-4">
      {loading && <p role="status">{t("loading")}</p>}
      {error && <p role="alert">{t("workflow.load_failed")}</p>}
      {reorderFailed && <p role="alert">{t("workflow.save_failed")}</p>}
      {canEdit && data && editing === undefined && (
        <Button disabled={states.length >= 50} onClick={() => setEditing(null)}>
          {t("workflow.new_state")}
        </Button>
      )}
      {canEdit && editing !== undefined && (
        <form
          key={editing ?? "new"}
          className="rounded-md border p-4"
          onSubmit={(event) =>
            void submit(event, async (values) => {
              const input = {
                name: formValue(values, "name"),
                color: formValue(values, "color"),
                description: formValue(values, "description").trim() || null,
              };
              if (editedState)
                await update({
                  variables: { id: editedState.id, input },
                });
              else
                await create({
                  variables: { input: { ...input, type: category } },
                });
              setEditing(undefined);
              await refetch();
            })
          }
        >
          <FieldSet disabled={pending}>
            <Input
              name="name"
              label={t("workflow.name")}
              defaultValue={editedState?.name}
              maxLength={120}
              required
            />
            <Input
              name="color"
              label={t("workflow.color")}
              type="color"
              className="w-24"
              defaultValue={editedState?.color ?? "#64748b"}
            />
            <Textarea
              name="description"
              label={t("workflow.description")}
              defaultValue={editedState?.description ?? ""}
              maxLength={5000}
            />
            {!editedState && (
              <Select<WorkflowStateType>
                label={t("workflow.category")}
                items={categories}
                value={category}
                onValueChange={(value) => {
                  if (value) setCategory(value);
                }}
              />
            )}
            {failed && <p role="alert">{t("workflow.save_failed")}</p>}
            <div className="flex gap-2">
              <Button type="submit">{t("common:action.save")}</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditing(undefined)}
              >
                {t("common:action.cancel")}
              </Button>
            </div>
          </FieldSet>
        </form>
      )}
      {data &&
        categories.map(({ value: type, label }) => {
          const group = states.filter((state) => state.type === type);
          if (group.length === 0) return null;
          return (
            <section key={type} className="space-y-2" aria-label={label}>
              <h2 className="font-medium">{label}</h2>
              <ul className="divide-y rounded-md border">
                {group.map((state, index) => (
                  <li
                    key={state.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-2"
                    onDragOver={(event) => {
                      if (
                        !moving &&
                        dragging?.type === type &&
                        dragging.id !== state.id
                      ) {
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                      }
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      if (
                        moving ||
                        dragging?.type !== type ||
                        dragging.id === state.id
                      )
                        return;
                      const row = event.currentTarget.getBoundingClientRect();
                      const before = event.clientY < row.top + row.height / 2;
                      void move(
                        dragging.id,
                        before ? { beforeId: state.id } : { afterId: state.id },
                      );
                      setDragging(undefined);
                    }}
                  >
                    <div className="min-w-0 space-y-1 px-2">
                      <span className="flex items-center gap-2">
                        {canEdit && group.length > 1 && (
                          <span
                            draggable={!moving && !pending}
                            className="cursor-grab active:cursor-grabbing"
                            title={t("workflow.drag_to_reorder")}
                            onDragStart={(event) => {
                              event.dataTransfer.effectAllowed = "move";
                              event.dataTransfer.setData(
                                "text/plain",
                                state.id,
                              );
                              setDragging({ id: state.id, type });
                            }}
                            onDragEnd={() => setDragging(undefined)}
                          >
                            <GripVertical
                              className="text-muted-foreground size-4"
                              aria-hidden
                            />
                          </span>
                        )}
                        <svg aria-hidden className="size-3" viewBox="0 0 8 8">
                          <circle cx="4" cy="4" r="4" fill={state.color} />
                        </svg>
                        {state.name}
                      </span>
                      {state.description && (
                        <p className="text-muted-foreground text-sm wrap-anywhere">
                          {state.description}
                        </p>
                      )}
                    </div>
                    {canEdit && (
                      <div className="flex flex-wrap gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={moving || pending}
                          onClick={() => setEditing(state.id)}
                        >
                          {t("common:action.edit")}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={index === 0 || moving || pending}
                          onClick={() =>
                            void move(state.id, {
                              beforeId: group[index - 1].id,
                            })
                          }
                        >
                          {t("workflow.move_up")}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={
                            index === group.length - 1 || moving || pending
                          }
                          onClick={() =>
                            void move(state.id, {
                              afterId: group[index + 1].id,
                            })
                          }
                        >
                          {t("workflow.move_down")}
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
    </div>
  );
}
