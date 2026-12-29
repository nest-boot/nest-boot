import { Gauge } from "lucide-react";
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
import { issueStatusOption } from "../../components/status-icon.js";
import { PrioritySelect } from "../../components/priority-property.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { WorkspaceDateChip } from "../../components/workspace-date-field.js";
import { CustomFieldInputs } from "../../components/custom-field-inputs.js";
import { useCustomFieldForm } from "../../hooks/use-custom-field-form.js";
import {
  priorityFromSelection,
  unsetPriority,
} from "../../hooks/use-priority-options.js";
import { markdownMaxLength } from "../../components/markdown-image-upload.js";
import { DescriptionFields } from "../../components/description-fields.js";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../../components/workspace-form.js";
import { CycleSelect } from "../../cycles/cycle-select.js";
import { WorkspaceMemberSelect } from "../../components/workspace-member-select.js";
import { IssueProjectSelect } from "./issue-project-select.js";
import { IssueParentSelect } from "./issue-parent-select.js";
import type { AttachmentFile } from "../../components/attachment-list.js";
import type { useEstimation } from "./use-estimation.js";
import type { IssueStatusType } from "@/gql/graphql.js";
import type { ListedIssue } from "./use-issue-list.js";

const issueCreateMutation = graphql(`
  mutation IssueCreate($input: IssueCreateInput!) {
    issueCreate(input: $input) {
      id
    }
  }
`);
export const issueUpdateMutation = graphql(`
  mutation IssueUpdate($id: ID!, $input: IssueUpdateInput!) {
    issueUpdate(id: $id, input: $input) {
      id
    }
  }
`);
export type IssueEditorOptions = {
  estimation: ReturnType<typeof useEstimation>;
  statusOptions: Array<{
    value: string;
    label: string;
    type: IssueStatusType;
    color: string;
  }>;
  defaultStatusId: string | undefined;
};

export function IssueEditor({
  estimation,
  issue,
  fixedParent,
  statusOptions,
  defaultStatusId,
  onClose,
  onSaved,
}: IssueEditorOptions & {
  issue: ListedIssue | null;
  fixedParent?: { id: string; number: number };
  onClose: () => void;
  onSaved: (createdId?: string) => Promise<void>;
}) {
  const { t } = useTranslation("issue");
  const { pending, failed, submit } = useFormRequest();
  const ability = useAbility();
  const [description, setDescription] = useState(issue?.description ?? "");
  const [files, setFiles] = useState<Array<AttachmentFile>>([]);
  const [uploading, setUploading] = useState(false);
  const { workflowSettings, slug: workspaceSelector } =
    useSelectedWorkspaceContext();
  const request = workspaceRequest(workspaceSelector);
  const fields = useCustomFieldForm(workspaceSelector, "ISSUE", !!issue);
  const [issueCreate] = useMutation(issueCreateMutation, { context: request });
  const [issueUpdate] = useMutation(issueUpdateMutation, { context: request });
  const availableStatuses = statusOptions.filter(
    (option) =>
      (option.type !== "DUPLICATE" &&
        (option.type !== "TRIAGE" || workflowSettings?.triageEnabled)) ||
      option.value === issue?.status.id,
  );
  const [statusId, setStatusId] = useState(issue?.status.id ?? defaultStatusId);
  const unstartedId =
    statusOptions.find(
      (option) =>
        option.value === defaultStatusId && option.type === "UNSTARTED",
    )?.value ??
    statusOptions.find((option) => option.type === "UNSTARTED")?.value;
  const [estimate, setEstimate] = useState(issue?.estimate ?? null);
  const choices = estimation.settings?.issueEstimationScale ?? [];
  const outsideScale = estimate != null && !choices.includes(estimate);
  const levels = outsideScale ? [estimate, ...choices] : choices;
  const [cycleId, setCycleId] = useState<string | null>();
  const statusType = statusOptions.find(
    (option) => option.value === statusId,
  )?.type;
  const canReadProject = ability.can("read", "Project");
  const [projectId, setProjectId] = useState(issue?.project?.id ?? "");
  const [parentId, setParentId] = useState<string | null>();
  const [assigneeId, setAssigneeId] = useState<string | null>();
  const [priorityValue, setPriorityValue] = useState(
    String(issue?.priority ?? unsetPriority),
  );
  const missingPriority =
    workflowSettings?.triageEnabled &&
    workflowSettings.triageRequirePriority &&
    issue?.status.type === "TRIAGE" &&
    statusType !== "TRIAGE" &&
    statusType !== "CANCELED" &&
    priorityValue === unsetPriority;

  const blocked =
    (!statusId && ability.can("read", "Cycle")) ||
    uploading ||
    !fields.ready ||
    missingPriority ||
    description.length > markdownMaxLength;
  return (
    <FormDialog
      size="xl"
      title={
        issue
          ? `#${issue.number}`
          : fixedParent
            ? t("sub_issue.create")
            : t("new")
      }
      summary={
        fixedParent && (
          <span className="text-muted-foreground me-auto">
            {t("parent.badge", { identifier: `#${fixedParent.number}` })}
          </span>
        )
      }
      submitLabel={t(issue ? "common:action.save" : "common:action.create")}
      disabled={blocked}
      onCancel={onClose}
      pending={pending}
      dirty={
        files.length > 0 ||
        uploading ||
        estimate !== (issue?.estimate ?? null) ||
        projectId !== (issue?.project?.id ?? "") ||
        (cycleId !== undefined && cycleId !== (issue?.cycle?.id ?? null)) ||
        (parentId !== undefined && parentId !== (issue?.parent?.id ?? null)) ||
        (assigneeId !== undefined &&
          assigneeId !== (issue?.assignee?.id ?? null))
      }
      onSubmit={(event) => {
        void submit(event, async (values) => {
          const input = {
            ...(files.length && {
              attachmentFileIdsToAdd: files.map((f) => f.id),
            }),
            title: formValue(values, "title"),
            description: formValue(values, "description") || null,
            ...(statusId && issue?.status.id !== statusId && { statusId }),
            projectId: canReadProject ? projectId || null : undefined,
            // Entering Backlog clears the assignment on the server. Keep the draft if the user changes back.
            cycleId: statusType === "BACKLOG" && cycleId ? undefined : cycleId,
            parentId:
              fixedParent?.id ?? (issue ? parentId : (parentId ?? null)),
            assigneeId,
            estimate:
              issue && estimate === issue.estimate ? undefined : estimate,
            dueDate: formValue(values, "dueDate") || null,
            priority: priorityFromSelection(formValue(values, "priority")),
          };
          if (issue) await issueUpdate({ variables: { id: issue.id, input } });
          else {
            const customFields = fields.validateAndCollectValues(values);
            if (!customFields) return;
            const { data } = await issueCreate({
              variables: { input: { ...input, customFields } },
            });
            return onSaved(data?.issueCreate.id);
          }
          await onSaved();
        });
      }}
    >
      <FieldSet disabled={pending}>
        <FormLayout>
          <FormLayoutItem>
            <DescriptionFields
              compact
              title={{
                label: t(fixedParent ? "sub_issue.field_title" : "field.title"),
                name: "title",
                maxLength: 240,
                defaultValue: issue?.title,
              }}
              placeholder={t("description_placeholder")}
              value={description}
              onValueChange={setDescription}
              disabled={pending}
              resource="Issue"
              files={files}
              onFilesChange={setFiles}
              onUploading={setUploading}
            >
              <PropertyBar label={t("common:detail.properties")}>
                <PropertySelect
                  variant="chip"
                  label={t("common:field.status")}
                  name="statusId"
                  disabled={pending}
                  value={statusId ?? ""}
                  onValueChange={(id) => {
                    if (id) setStatusId(id);
                  }}
                  items={availableStatuses.map(issueStatusOption)}
                />

                <PrioritySelect
                  name="priority"
                  disabled={pending}
                  value={priorityValue}
                  onValueChange={setPriorityValue}
                />

                {ability.can("read", "WorkspaceMember") && (
                  <WorkspaceMemberSelect
                    label={t("assignee")}
                    emptyLabel={t("unassigned")}
                    initialMember={issue?.assignee}
                    value={assigneeId}
                    disabled={pending}
                    onChange={setAssigneeId}
                  />
                )}
                {estimation.enabled && (
                  <PropertySelect
                    variant="chip"
                    label={t("common:field.estimate")}
                    icon={<Gauge aria-hidden />}
                    emptyValue="none"
                    disabled={pending}
                    items={[
                      { value: "none", label: estimation.label(null) },
                      ...levels.map((value) => ({
                        value: String(value),
                        label: estimation.label(value),
                      })),
                    ]}
                    value={estimate === null ? "none" : String(estimate)}
                    onValueChange={(value) => {
                      if (value)
                        setEstimate(value === "none" ? null : Number(value));
                    }}
                  />
                )}

                <WorkspaceDateChip
                  disabled={pending}
                  label={t("common:field.due_date")}
                  name="dueDate"
                  initialValue={issue?.dueDate}
                />

                {canReadProject && (
                  <IssueProjectSelect
                    variant="chip"
                    project={issue?.project}
                    value={projectId || null}
                    onChange={(id) => setProjectId(id ?? "")}
                    disabled={pending}
                  />
                )}
                {ability.can("read", "Cycle") &&
                  (workflowSettings?.cyclesEnabled || issue?.cycle) && (
                    <CycleSelect
                      variant="chip"
                      status={statusType}
                      previousStatus={issue?.status.type}
                      current={issue?.cycle}
                      value={cycleId}
                      onChange={(id) => {
                        if (id && unstartedId && statusType === "BACKLOG") {
                          setStatusId(unstartedId);
                        }
                        setCycleId(id);
                      }}
                      disabled={pending}
                    />
                  )}
                {!fixedParent && (
                  <IssueParentSelect
                    variant="chip"
                    currentIssueId={issue?.id}
                    parent={issue?.parent}
                    value={parentId}
                    disabled={pending}
                    onChange={setParentId}
                  />
                )}
              </PropertyBar>
              {missingPriority && (
                <p role="alert" className="text-destructive text-sm">
                  {t("triage.priority_required")}
                </p>
              )}
              {estimation.enabled && outsideScale && (
                <p className="text-muted-foreground text-xs">
                  {t("estimate.rescale")}
                </p>
              )}
            </DescriptionFields>
          </FormLayoutItem>
          {!issue && <CustomFieldInputs fields={fields} />}
          {estimation.error && (
            <FormLayoutItem>
              <p role="alert">{t("estimate.error")}</p>
            </FormLayoutItem>
          )}
          {failed && (
            <FormLayoutItem>
              <p role="alert">{t("save_failed")}</p>
            </FormLayoutItem>
          )}
        </FormLayout>
      </FieldSet>
    </FormDialog>
  );
}
