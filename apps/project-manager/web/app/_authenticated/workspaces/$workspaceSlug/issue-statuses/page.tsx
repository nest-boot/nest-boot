import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { GripVertical } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardFooter } from "@/components/ui/card.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { QueryReadError } from "@/components/query-feedback.js";
import {
  FormLayout,
  FormLayoutItem,
} from "@/components/thread-ui/form-layout/index.js";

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
import { IssueStatusType } from "@/gql/graphql";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import type { IssueStatusMoveInput } from "@/gql/graphql";

const issueStatusesQuery = graphql(`
  query WorkspaceIssueStatusesForSettings {
    selectedWorkspace {
      id
      issueStatuses(first: 50) {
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

const issueStatusCreateMutation = graphql(`
  mutation IssueStatusCreate($input: IssueStatusCreateInput!) {
    issueStatusCreate(input: $input) {
      id
    }
  }
`);

const issueStatusUpdateMutation = graphql(`
  mutation IssueStatusUpdate($id: ID!, $input: IssueStatusUpdateInput!) {
    issueStatusUpdate(id: $id, input: $input) {
      id
    }
  }
`);

const issueStatusMoveMutation = graphql(`
  mutation IssueStatusMove($id: ID!, $input: IssueStatusMoveInput!) {
    issueStatusMove(id: $id, input: $input) {
      id
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/issue-statuses/",
)({
  component: IssueStatusesPage,
});

function IssueStatusesPage() {
  const { t } = useTranslation("issue");
  const ability = useAbility();
  const workspace = useSelectedWorkspaceContext();

  if (!ability.can("read", "IssueStatus"))
    return (
      <Page variant="compact" title={t("status_settings.title")}>
        <p>{t("status_settings.read_denied")}</p>
      </Page>
    );
  return (
    <WorkspaceIssueStatusSettings
      key={workspace.id}
      canEdit={ability.can("write", "IssueStatus")}
    />
  );
}

function WorkspaceIssueStatusSettings({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation(["issue", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const { data, error, loading, refetch } = useQuery(issueStatusesQuery, {
    context,
    fetchPolicy: "no-cache",
  });
  const [issueStatusCreate] = useMutation(issueStatusCreateMutation, {
    context,
  });
  const [issueStatusUpdate] = useMutation(issueStatusUpdateMutation, {
    context,
  });
  const [issueStatusMove] = useMutation(issueStatusMoveMutation, { context });
  const [editing, setEditing] = useState<string | null>();
  const [category, setCategory] = useState<IssueStatusType>("UNSTARTED");
  const [moving, setMoving] = useState(false);
  const [dragging, setDragging] = useState<{
    id: string;
    type: IssueStatusType;
  }>();
  const [reorderFailed, setReorderFailed] = useState(false);
  const { pending, failed, submit } = useFormRequest();
  const categories = [
    { value: IssueStatusType.TRIAGE, label: t("status.triage") },
    { value: IssueStatusType.BACKLOG, label: t("status.backlog") },
    { value: IssueStatusType.UNSTARTED, label: t("status.todo") },
    { value: IssueStatusType.STARTED, label: t("status.in_progress") },
    { value: IssueStatusType.COMPLETED, label: t("status.done") },
    { value: IssueStatusType.CANCELED, label: t("status.canceled") },
    { value: IssueStatusType.DUPLICATE, label: t("status.duplicate") },
  ];
  const statuses =
    data?.selectedWorkspace?.issueStatuses.edges.map(({ node }) => node) ?? [];
  const busy = moving || editing !== undefined;
  const editedStatus = statuses.find((status) => status.id === editing);

  async function move(id: string, input: IssueStatusMoveInput) {
    setMoving(true);
    setReorderFailed(false);
    try {
      await issueStatusMove({ variables: { id, input } });
      await refreshAfterMutation(refetch, { retryInPage: true });
    } catch {
      setReorderFailed(true);
    } finally {
      setMoving(false);
    }
  }

  return (
    <Page
      variant="compact"
      title={t("status_settings.title")}
      primaryAction={
        canEdit && data && editing === undefined
          ? {
              label: t("status_settings.new_status"),
              disabled: moving || statuses.length >= 50,
              onAction: () => setEditing(null),
            }
          : undefined
      }
    >
      <PageLayout>
        <PageLayoutSection>
          {canEdit && editing !== undefined && (
            <form
              key={editing ?? "new"}
              onSubmit={(event) =>
                void submit(event, async (values) => {
                  const input = {
                    name: formValue(values, "name"),
                    color: formValue(values, "color"),
                    description:
                      formValue(values, "description").trim() || null,
                  };
                  if (editedStatus)
                    await issueStatusUpdate({
                      variables: { id: editedStatus.id, input },
                    });
                  else
                    await issueStatusCreate({
                      variables: { input: { ...input, type: category } },
                    });
                  setEditing(undefined);
                  await refreshAfterMutation(refetch, {
                    retryInPage: true,
                  });
                })
              }
            >
              <Card>
                <CardContent>
                  <FieldSet disabled={pending}>
                    <FormLayout>
                      <FormLayoutItem span="1/2">
                        <Input
                          name="name"
                          label={t("status_settings.name")}
                          defaultValue={editedStatus?.name}
                          maxLength={120}
                          required
                        />
                      </FormLayoutItem>
                      <FormLayoutItem span="1/2">
                        <Input
                          name="color"
                          label={t("status_settings.color")}
                          type="color"
                          className="w-24"
                          defaultValue={editedStatus?.color ?? "#64748b"}
                        />
                      </FormLayoutItem>
                      <FormLayoutItem>
                        <Textarea
                          name="description"
                          label={t("status_settings.description")}
                          defaultValue={editedStatus?.description ?? ""}
                          maxLength={5000}
                        />
                      </FormLayoutItem>
                      {!editedStatus && (
                        <FormLayoutItem>
                          <Select<IssueStatusType>
                            label={t("status_settings.category")}
                            items={categories.filter(
                              ({ value }) =>
                                value !== IssueStatusType.DUPLICATE,
                            )}
                            value={category}
                            onValueChange={(value) => {
                              if (value) setCategory(value);
                            }}
                          />
                        </FormLayoutItem>
                      )}
                    </FormLayout>
                    {failed && (
                      <p role="alert">{t("status_settings.save_failed")}</p>
                    )}
                  </FieldSet>
                </CardContent>
                <CardFooter>
                  <div className="flex gap-2">
                    <Button type="submit" loading={pending}>
                      {t("common:action.save")}
                    </Button>
                    <Button
                      type="button"
                      disabled={pending}
                      variant="outline"
                      onClick={() => setEditing(undefined)}
                    >
                      {t("common:action.cancel")}
                    </Button>
                  </div>
                </CardFooter>
              </Card>
            </form>
          )}
          <Card size="sm">
            <CardContent>
              <div className="space-y-4">
                {loading && <p role="status">{t("common:query.loading")}</p>}
                {error && <QueryReadError retry={refetch} />}
                {reorderFailed && (
                  <p role="alert">{t("status_settings.save_failed")}</p>
                )}
                {data &&
                  categories.map(({ value: type, label }) => {
                    const group = statuses.filter(
                      (status) => status.type === type,
                    );
                    if (group.length === 0) return null;
                    return (
                      <section
                        key={type}
                        className="space-y-2"
                        aria-label={label}
                      >
                        <h2 className="font-medium">{label}</h2>
                        <ul className="divide-y">
                          {group.map((status, index) => (
                            <li
                              key={status.id}
                              className="flex flex-wrap items-center justify-between gap-2 p-2"
                              onDragOver={(event) => {
                                if (
                                  !moving &&
                                  dragging?.type === type &&
                                  dragging.id !== status.id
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
                                  dragging.id === status.id
                                )
                                  return;
                                const row =
                                  event.currentTarget.getBoundingClientRect();
                                const before =
                                  event.clientY < row.top + row.height / 2;
                                void move(
                                  dragging.id,
                                  before
                                    ? { beforeId: status.id }
                                    : { afterId: status.id },
                                );
                                setDragging(undefined);
                              }}
                            >
                              <div className="min-w-0 space-y-1 px-2">
                                <span className="flex items-center gap-2">
                                  {canEdit && group.length > 1 && (
                                    <span
                                      draggable={!busy}
                                      className="cursor-grab active:cursor-grabbing"
                                      title={t(
                                        "status_settings.drag_to_reorder",
                                      )}
                                      onDragStart={(event) => {
                                        event.dataTransfer.effectAllowed =
                                          "move";
                                        event.dataTransfer.setData(
                                          "text/plain",
                                          status.id,
                                        );
                                        setDragging({ id: status.id, type });
                                      }}
                                      onDragEnd={() => setDragging(undefined)}
                                    >
                                      <GripVertical
                                        className="text-muted-foreground size-4"
                                        aria-hidden
                                      />
                                    </span>
                                  )}
                                  <svg
                                    aria-hidden
                                    className="size-3"
                                    viewBox="0 0 8 8"
                                  >
                                    <circle
                                      cx="4"
                                      cy="4"
                                      r="4"
                                      fill={status.color}
                                    />
                                  </svg>
                                  {status.name}
                                </span>
                                {status.description && (
                                  <p className="text-muted-foreground text-sm wrap-anywhere">
                                    {status.description}
                                  </p>
                                )}
                              </div>
                              {canEdit && (
                                <div className="flex flex-wrap gap-1">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={busy}
                                    onClick={() => setEditing(status.id)}
                                  >
                                    {t("common:action.edit")}
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={index === 0 || busy}
                                    onClick={() =>
                                      void move(status.id, {
                                        beforeId: group[index - 1].id,
                                      })
                                    }
                                  >
                                    {t("status_settings.move_up")}
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={
                                      index === group.length - 1 || busy
                                    }
                                    onClick={() =>
                                      void move(status.id, {
                                        afterId: group[index + 1].id,
                                      })
                                    }
                                  >
                                    {t("status_settings.move_down")}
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
            </CardContent>
          </Card>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
