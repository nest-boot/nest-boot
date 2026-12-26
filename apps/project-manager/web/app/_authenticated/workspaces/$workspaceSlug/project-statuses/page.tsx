import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel, FieldSet } from "@/components/ui/field";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { ProjectStatusType } from "@/gql/graphql";

import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import {
  ProjectStatusLabel,
  useProjectStatusNames,
} from "../projects/components/project-status-label";

const statusesQuery = graphql(`
  query WorkspaceProjectStatusesForSettings {
    selectedWorkspace {
      id
      projectStatuses(first: 50, includeArchived: true) {
        edges {
          node {
            id
            name
            color
            description
            type
            indefinite
            archivedAt
          }
        }
      }
    }
  }
`);

const projectStatusCreateMutation = graphql(`
  mutation ProjectStatusCreate($input: ProjectStatusCreateInput!) {
    projectStatusCreate(input: $input) {
      id
    }
  }
`);

const projectStatusUpdateMutation = graphql(`
  mutation ProjectStatusUpdate($id: ID!, $input: ProjectStatusUpdateInput!) {
    projectStatusUpdate(id: $id, input: $input) {
      id
    }
  }
`);

const projectStatusMoveMutation = graphql(`
  mutation ProjectStatusMove($id: ID!, $input: ProjectStatusMoveInput!) {
    projectStatusMove(id: $id, input: $input) {
      id
    }
  }
`);

const projectStatusArchiveMutation = graphql(`
  mutation ProjectStatusArchive($id: ID!) {
    projectStatusArchive(id: $id) {
      id
    }
  }
`);

const projectStatusUnarchiveMutation = graphql(`
  mutation ProjectStatusUnarchive($id: ID!) {
    projectStatusUnarchive(id: $id) {
      id
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/project-statuses/",
)({ component: ProjectStatusesPage });

function ProjectStatusesPage() {
  const { t } = useTranslation("project");
  const ability = useAbility();
  const workspace = useSelectedWorkspaceContext();

  if (!ability.can("read", "ProjectStatus"))
    return (
      <Page variant="compact" title={t("status_settings.title")}>
        <p>{t("status_settings.read_denied")}</p>
      </Page>
    );
  return (
    <ProjectStatusSettings
      key={workspace.id}
      canEdit={ability.can("write", "ProjectStatus")}
    />
  );
}

function ProjectStatusSettings({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation(["project", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const { categories } = useProjectStatusNames();
  const categoryOptions = Object.values(ProjectStatusType).map((value) => ({
    value,
    label: categories[value],
  }));
  const { data, error, loading, refetch } = useQuery(statusesQuery, {
    context,
    fetchPolicy: "no-cache",
  });
  const [projectStatusCreate] = useMutation(projectStatusCreateMutation, {
    context,
  });
  const [projectStatusUpdate] = useMutation(projectStatusUpdateMutation, {
    context,
  });
  const [projectStatusMove] = useMutation(projectStatusMoveMutation, {
    context,
  });
  const [projectStatusArchive] = useMutation(projectStatusArchiveMutation, {
    context,
  });
  const [projectStatusUnarchive] = useMutation(projectStatusUnarchiveMutation, {
    context,
  });
  const [editing, setEditing] = useState<string | null>();
  const [category, setCategory] = useState<ProjectStatusType>(
    ProjectStatusType.PLANNED,
  );
  const [actionPending, setActionPending] = useState(false);
  const [actionError, setActionError] = useState<"archive" | "change">();
  const { pending, failed, submit } = useFormRequest();
  const statuses =
    data?.selectedWorkspace?.projectStatuses.edges.map(({ node }) => node) ??
    [];
  const edited = statuses.find(({ id }) => editing === id);

  async function runAction(
    action: () => Promise<unknown>,
    error: "archive" | "change" = "change",
  ) {
    setActionPending(true);
    setActionError(undefined);
    try {
      await action();
      await refreshAfterMutation(refetch, { retryInPage: true });
    } catch {
      setActionError(error);
    } finally {
      setActionPending(false);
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
              disabled: actionPending || statuses.length >= 50,
              onAction: () => {
                setCategory(ProjectStatusType.PLANNED);
                setEditing(null);
              },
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
                    description:
                      formValue(values, "description").trim() || null,
                    color: formValue(values, "color"),
                    indefinite: values.has("indefinite"),
                  };
                  if (edited) {
                    await projectStatusUpdate({
                      variables: { id: edited.id, input },
                    });
                  } else {
                    await projectStatusCreate({
                      variables: { input: { ...input, type: category } },
                    });
                  }
                  await refreshAfterMutation(refetch, {
                    retryInPage: true,
                  });
                  setEditing(undefined);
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
                          defaultValue={edited?.name}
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
                          defaultValue={edited?.color ?? "#64748b"}
                        />
                      </FormLayoutItem>
                      <FormLayoutItem>
                        <Textarea
                          name="description"
                          label={t("common:field.description")}
                          defaultValue={edited?.description ?? ""}
                          maxLength={5000}
                        />
                      </FormLayoutItem>
                      {!edited && (
                        <FormLayoutItem>
                          <Select<ProjectStatusType>
                            label={t("status_settings.category")}
                            items={categoryOptions}
                            value={category}
                            onValueChange={(value) => {
                              if (value) setCategory(value);
                            }}
                          />
                        </FormLayoutItem>
                      )}
                      <FormLayoutItem>
                        <Field orientation="horizontal">
                          <Checkbox
                            id="project-status-indefinite"
                            name="indefinite"
                            defaultChecked={edited?.indefinite}
                          />
                          <FieldLabel htmlFor="project-status-indefinite">
                            {t("status_settings.indefinite")}
                          </FieldLabel>
                        </Field>
                      </FormLayoutItem>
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
                {actionError && (
                  <p role="alert">
                    {actionError === "archive"
                      ? t("status_settings.archive_failed")
                      : t("status_settings.save_failed")}
                  </p>
                )}
                {categoryOptions.map(({ value: type, label }) => {
                  const group = statuses.filter(
                    (status) => status.type === type && !status.archivedAt,
                  );
                  if (!group.length) return null;
                  return (
                    <section
                      key={type}
                      className="space-y-2"
                      aria-label={label}
                    >
                      <h2 className="font-medium">{label}</h2>
                      <ul className="divide-y">
                        {group.map((status, index) => {
                          const { id } = status;
                          const previous = group[index - 1];
                          const next = group[index + 1];
                          const disabled =
                            actionPending || editing !== undefined;
                          return (
                            <li
                              key={id}
                              className="flex flex-wrap items-center justify-between gap-2 p-2"
                            >
                              <div>
                                <ProjectStatusLabel status={status} />
                                {status.description && (
                                  <p className="text-muted-foreground text-sm">
                                    {status.description}
                                  </p>
                                )}
                              </div>
                              {canEdit && (
                                <div className="flex flex-wrap gap-1">
                                  {previous && (
                                    <Button
                                      variant="ghost"
                                      disabled={disabled}
                                      onClick={() =>
                                        void runAction(() =>
                                          projectStatusMove({
                                            variables: {
                                              id,
                                              input: { beforeId: previous.id },
                                            },
                                          }),
                                        )
                                      }
                                    >
                                      {t("status_settings.move_up")}
                                    </Button>
                                  )}
                                  {next && (
                                    <Button
                                      variant="ghost"
                                      disabled={disabled}
                                      onClick={() =>
                                        void runAction(() =>
                                          projectStatusMove({
                                            variables: {
                                              id,
                                              input: { afterId: next.id },
                                            },
                                          }),
                                        )
                                      }
                                    >
                                      {t("status_settings.move_down")}
                                    </Button>
                                  )}
                                  <Button
                                    variant="ghost"
                                    disabled={disabled}
                                    onClick={() => setEditing(id)}
                                  >
                                    {t("status_settings.edit")}
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    disabled={disabled || group.length === 1}
                                    onClick={() =>
                                      void runAction(
                                        () =>
                                          projectStatusArchive({
                                            variables: { id },
                                          }),
                                        "archive",
                                      )
                                    }
                                  >
                                    {t("status_settings.archive")}
                                  </Button>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  );
                })}
                {statuses.some((status) => status.archivedAt) && (
                  <section
                    className="space-y-2"
                    aria-label={t("status_settings.archived")}
                  >
                    <h2 className="font-medium">
                      {t("status_settings.archived")}
                    </h2>
                    <ul className="divide-y">
                      {statuses
                        .filter((status) => status.archivedAt)
                        .map((status) => (
                          <li
                            key={status.id}
                            className="flex items-center justify-between gap-2 p-2"
                          >
                            <ProjectStatusLabel status={status} />
                            {canEdit && (
                              <Button
                                variant="ghost"
                                disabled={
                                  actionPending || editing !== undefined
                                }
                                onClick={() =>
                                  void runAction(() =>
                                    projectStatusUnarchive({
                                      variables: { id: status.id },
                                    }),
                                  )
                                }
                              >
                                {t("status_settings.restore")}
                              </Button>
                            )}
                          </li>
                        ))}
                    </ul>
                  </section>
                )}
              </div>
            </CardContent>
          </Card>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
