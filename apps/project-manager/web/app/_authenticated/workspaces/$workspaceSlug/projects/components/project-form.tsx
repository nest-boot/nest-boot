import { useMutation } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { InlineEditor } from "@/components/form/inline-editor.js";
import {
  Card,
  CardContent,
  CardFooter,
} from "@/components/thread-ui/card/index.js";

import { Button } from "@/components/thread-ui/button";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { Input } from "@/components/thread-ui/input";
import { Select } from "@/components/thread-ui/select";
import { Textarea } from "@/components/thread-ui/textarea";
import { FieldLegend, FieldSet } from "@/components/thread-ui/field/index.js";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { WorkspaceDateField } from "../../components/workspace-date-field";
import { CustomFieldInputs } from "../../components/custom-field-inputs";
import { useCustomFieldForm } from "../../hooks/use-custom-field-form";
import {
  priorityFromSelection,
  unsetPriority,
  usePriorityOptions,
} from "../../hooks/use-priority-options";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";
import { ProjectPeopleFields } from "./project-people-fields";
import { useProjectStatusOptions } from "./use-project-status-options";
import type { PeopleChanges, Person } from "./project-people-fields";

const projectCreateMutation = graphql(`
  mutation ProjectCreate($input: ProjectCreateInput!) {
    projectCreate(input: $input) {
      id
    }
  }
`);

const projectUpdateMutation = graphql(`
  mutation ProjectUpdate($id: ID!, $input: ProjectUpdateInput!) {
    projectUpdate(id: $id, input: $input) {
      id
    }
  }
`);

export function ProjectForm({
  project,
  onCancel,
  onSaved,
}: {
  project?: {
    id: string;
    name: string;
    description?: string | null;
    startDate?: string | null;
    targetDate?: string | null;
    priority?: number | null;
    status: { id: string };
    leader?: Person | null;
    members?: {
      edges: Array<{ node: Person }>;
      pageInfo: { hasNextPage: boolean };
    };
  };
  onCancel: () => void;
  onSaved: (projectId: string) => Promise<unknown>;
}) {
  const { t } = useTranslation(["project", "common"]);
  const ability = useAbility();
  const [people, setPeople] = useState<PeopleChanges>({});
  const priority = usePriorityOptions();
  const statuses = useProjectStatusOptions();
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const fields = useCustomFieldForm(workspace.slug, "PROJECT", !!project);
  const [projectCreate] = useMutation(projectCreateMutation, { context });
  const [projectUpdate] = useMutation(projectUpdateMutation, { context });
  const [invalidDates, setInvalidDates] = useState(false);
  const { pending, failed, submit } = useFormRequest();

  return (
    <InlineEditor
      pending={pending}
      deferredDefaults={{ statusId: project?.status.id ?? "default" }}
      dirty={Object.values(people).some((value) => value !== undefined)}
      className="max-w-xl"
      onSubmit={(event) =>
        void submit(event, async (data) => {
          const statusId = formValue(data, "statusId");
          const startDate = formValue(data, "startDate") || null;
          const targetDate = formValue(data, "targetDate") || null;
          const invalid = !!(
            startDate &&
            targetDate &&
            startDate > targetDate &&
            (startDate !== project?.startDate ||
              targetDate !== project?.targetDate)
          );
          setInvalidDates(invalid);
          if (invalid) return;
          const input = {
            ...people,
            name: formValue(data, "name"),
            description: formValue(data, "description") || null,
            startDate:
              startDate === (project?.startDate ?? null)
                ? undefined
                : startDate,
            targetDate:
              targetDate === (project?.targetDate ?? null)
                ? undefined
                : targetDate,
            priority: priorityFromSelection(formValue(data, "priority")),
            statusId:
              statusId &&
              statusId !== "default" &&
              statusId !== project?.status.id
                ? statusId
                : undefined,
          };
          if (project) {
            await projectUpdate({ variables: { id: project.id, input } });
            await onSaved(project.id);
          } else {
            const customFields = fields.validateAndCollectValues(data);
            if (!customFields) return;
            const { data: created } = await projectCreate({
              variables: {
                input: { ...input, customFields },
              },
            });
            if (created) await onSaved(created.projectCreate.id);
          }
        })
      }
    >
      <Card>
        <CardContent>
          <FieldSet disabled={pending}>
            <FieldLegend>{project ? t("edit") : t("new")}</FieldLegend>
            <FormLayout>
              <FormLayoutItem>
                <Input
                  label={t("name")}
                  name="name"
                  required
                  maxLength={120}
                  defaultValue={project?.name}
                />
              </FormLayoutItem>
              <FormLayoutItem>
                <Textarea
                  label={t("common:field.description")}
                  name="description"
                  maxLength={5000}
                  defaultValue={project?.description ?? ""}
                />
              </FormLayoutItem>
              <FormLayoutItem span="1/2">
                <WorkspaceDateField
                  name="startDate"
                  label={t("common:field.start_date")}
                  initialValue={project?.startDate}
                />
              </FormLayoutItem>
              <FormLayoutItem span="1/2">
                <WorkspaceDateField
                  name="targetDate"
                  label={t("target_date")}
                  initialValue={project?.targetDate}
                />
              </FormLayoutItem>
              <FormLayoutItem>
                <Select<string>
                  label={t("common:field.status")}
                  name="statusId"
                  defaultValue={project?.status.id ?? "default"}
                  disabled={statuses.loading || Boolean(statuses.error)}
                  error={
                    statuses.error
                      ? t("status_settings.load_failed")
                      : undefined
                  }
                  items={
                    project
                      ? statuses.options
                      : [
                          { value: "default", label: t("default_status") },
                          ...statuses.options,
                        ]
                  }
                />
              </FormLayoutItem>
              <FormLayoutItem>
                <Select<string>
                  label={priority.label}
                  name="priority"
                  defaultValue={String(project?.priority ?? unsetPriority)}
                  items={priority.options}
                />
              </FormLayoutItem>
              {ability.can("read", "WorkspaceMember") && (
                <FormLayoutItem>
                  {project?.members?.pageInfo.hasNextPage ? (
                    <p>{t("load_before_edit")}</p>
                  ) : (
                    <ProjectPeopleFields
                      leader={project?.leader}
                      initial={
                        project?.members?.edges.map(({ node }) => node) ?? []
                      }
                      onChange={setPeople}
                    />
                  )}
                </FormLayoutItem>
              )}
              {!project && <CustomFieldInputs fields={fields} />}
            </FormLayout>
            {invalidDates && (
              <p role="alert" className="text-destructive">
                {t("date_order")}
              </p>
            )}
            {failed && (
              <p role="alert">
                {project ? t("update_failed") : t("create_failed")}
              </p>
            )}
          </FieldSet>
        </CardContent>
        <CardFooter>
          <div className="flex gap-2">
            <Button type="submit" loading={pending} disabled={!fields.ready}>
              {t(project ? "common:action.save" : "common:action.create")}
            </Button>
            <Button
              type="button"
              disabled={pending}
              variant="outline"
              onClick={onCancel}
            >
              {t("common:action.cancel")}
            </Button>
          </div>
        </CardFooter>
      </Card>
    </InlineEditor>
  );
}
