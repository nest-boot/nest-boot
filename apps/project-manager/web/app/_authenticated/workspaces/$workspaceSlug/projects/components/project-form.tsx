import { useMutation } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormDialog } from "@/components/form/form-dialog.js";

import {
  FormLayout,
  FormLayoutItem,
} from "@/components/thread-ui/form-layout/index.js";
import {
  PropertyBar,
  PropertySelect,
} from "@/components/thread-ui/property-list/index.js";
import { FieldSet } from "@/components/thread-ui/field/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { StatusIcon } from "../../components/status-icon.js";
import { PrioritySelect } from "../../components/priority-property.js";
import { descriptionLimits } from "../../components/markdown-image-upload.js";
import { DescriptionFields } from "../../components/description-fields.js";
import { WorkspaceDateChip } from "../../components/workspace-date-field.js";
import { CustomFieldInputs } from "../../components/custom-field-inputs.js";
import { useCustomFieldForm } from "../../hooks/use-custom-field-form.js";
import {
  priorityFromSelection,
  unsetPriority,
} from "../../hooks/use-priority-options.js";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { WorkspaceMemberSelect } from "../../components/workspace-member-select.js";
import { useProjectPeople } from "./use-project-people.js";
import { useProjectStatusOptions } from "./use-project-status-options.js";
import type { MemberOption } from "../../components/workspace-member-select.js";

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
    leader?: MemberOption | null;
    members?: {
      edges: Array<{ node: MemberOption }>;
      pageInfo: { hasNextPage: boolean };
    };
  };
  onCancel: () => void;
  onSaved: (projectId: string) => Promise<unknown>;
}) {
  const { t } = useTranslation(["project", "common"]);
  const ability = useAbility();
  const [description, setDescription] = useState(project?.description ?? "");
  const [uploading, setUploading] = useState(false);
  const canReadMembers = ability.can("read", "WorkspaceMember");
  const hasMoreMembers = project?.members?.pageInfo.hasNextPage;
  const people = useProjectPeople(
    project?.leader,
    project?.members?.edges.map(({ node }) => node) ?? [],
  );
  const statuses = useProjectStatusOptions();
  const statusItems = statuses.options.map((option) => ({
    ...option,
    icon: <StatusIcon project status={option} />,
  }));
  const defaultStatus = statusItems.find(
    (item) => item.value === statuses.defaultStatus?.value,
  );
  const [selectedStatus, setSelectedStatus] = useState(
    project?.status.id ?? "default",
  );
  const [selectedPriority, setSelectedPriority] = useState(
    String(project?.priority ?? unsetPriority),
  );
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const fields = useCustomFieldForm(workspace.slug, "PROJECT", !!project);
  const [projectCreate] = useMutation(projectCreateMutation, { context });
  const [projectUpdate] = useMutation(projectUpdateMutation, { context });
  const [invalidDates, setInvalidDates] = useState(false);
  const { pending, failed, submit } = useFormRequest();
  const blocked =
    !fields.ready ||
    uploading ||
    description.length > descriptionLimits.Project;

  return (
    <FormDialog
      size="xl"
      title={project ? t("edit") : t("new")}
      submitLabel={t(project ? "common:action.save" : "common:action.create")}
      disabled={blocked}
      onCancel={onCancel}
      pending={pending}
      deferredDefaults={{ statusId: project?.status.id ?? "default" }}
      dirty={
        uploading ||
        Object.values(people.changes).some((value) => value !== undefined)
      }
      onSubmit={(event) => {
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
            ...people.changes,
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
        });
      }}
    >
      <FieldSet disabled={pending}>
        <FormLayout>
          <FormLayoutItem>
            <DescriptionFields
              resource="Project"
              compact
              title={{
                label: t("common:field.name"),
                name: "name",
                maxLength: 120,
                defaultValue: project?.name,
              }}
              placeholder={t("description_placeholder")}
              value={description}
              onValueChange={setDescription}
              disabled={pending}
              onUploading={setUploading}
            >
              <PropertyBar label={t("common:detail.properties")}>
                <PropertySelect
                  variant="chip"
                  label={t("common:field.status")}
                  name="statusId"
                  value={selectedStatus}
                  onValueChange={(value) => {
                    if (value) setSelectedStatus(value);
                  }}
                  disabled={
                    pending || statuses.loading || Boolean(statuses.error)
                  }
                  items={
                    project
                      ? statusItems
                      : [
                          {
                            value: "default",
                            icon: defaultStatus?.icon,
                            label: defaultStatus?.label ?? t("status.backlog"),
                          },
                          ...statusItems.filter(
                            (option) =>
                              option.value !== statuses.defaultStatus?.value,
                          ),
                        ]
                  }
                />
                <PrioritySelect
                  name="priority"
                  disabled={pending}
                  value={selectedPriority}
                  onValueChange={setSelectedPriority}
                />
                {canReadMembers && !hasMoreMembers && (
                  <>
                    <WorkspaceMemberSelect
                      label={t("leader.label")}
                      emptyLabel={t("leader.empty")}
                      initialMember={project?.leader}
                      value={people.leaderId}
                      disabled={pending}
                      onChange={people.changeLeader}
                    />
                    <WorkspaceMemberSelect
                      multiple
                      {...people.memberProps}
                      disabled={pending}
                      locked={
                        people.leaderId
                          ? new Map([[people.leaderId, t("leader.label")]])
                          : undefined
                      }
                    />
                  </>
                )}
                <WorkspaceDateChip
                  name="startDate"
                  showLabel
                  disabled={pending}
                  label={t("common:field.start_date")}
                  initialValue={project?.startDate}
                />
                <WorkspaceDateChip
                  name="targetDate"
                  showLabel
                  disabled={pending}
                  label={t("target_date")}
                  initialValue={project?.targetDate}
                />
              </PropertyBar>
              {statuses.error && (
                <p role="alert" className="text-destructive">
                  {t("status_settings.load_failed")}
                </p>
              )}
              {invalidDates && (
                <p role="alert" className="text-destructive">
                  {t("date_order")}
                </p>
              )}
            </DescriptionFields>
          </FormLayoutItem>
          {canReadMembers && hasMoreMembers && (
            <FormLayoutItem>
              <p>{t("load_before_edit")}</p>
            </FormLayoutItem>
          )}
          {!project && <CustomFieldInputs fields={fields} />}
          {failed && (
            <FormLayoutItem>
              <p role="alert">
                {project ? t("update_failed") : t("create_failed")}
              </p>
            </FormLayoutItem>
          )}
        </FormLayout>
      </FieldSet>
    </FormDialog>
  );
}
