import { useMutation, useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { InlineEditor } from "@/components/form/inline-editor.js";
import {
  Card,
  CardContent,
  CardFooter,
} from "@/components/thread-ui/card/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  FormLayout,
  FormLayoutItem,
} from "@/components/thread-ui/form-layout/index.js";
import { Input } from "@/components/thread-ui/input/index.js";
import { Select } from "@/components/thread-ui/select/index.js";
import { FieldLegend, FieldSet } from "@/components/thread-ui/field/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { WorkspaceDateField } from "../../components/workspace-date-field.js";
import { CustomFieldInputs } from "../../components/custom-field-inputs.js";
import { useCustomFieldForm } from "../../hooks/use-custom-field-form.js";
import {
  priorityFromSelection,
  unsetPriority,
  usePriorityOptions,
} from "../../hooks/use-priority-options.js";
import { MarkdownField } from "../../components/markdown-field.js";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../../components/workspace-form.js";
import { CycleSelect } from "../../cycles/cycle-select.js";
import { IssueAssigneeSelect } from "./issue-assignee-select.js";
import { IssueParentSelect } from "./issue-parent-select.js";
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
const issueUpdateMutation = graphql(`
  mutation IssueUpdate($id: ID!, $input: IssueUpdateInput!) {
    issueUpdate(id: $id, input: $input) {
      id
    }
  }
`);
const projectChoicesQuery = graphql(`
  query IssueProjectChoices($after: String) {
    projects(first: 30, after: $after) {
      edges {
        node {
          id
          name
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

export function IssueEditor({
  estimation,
  issue,
  workspaceSelector,
  statusOptions,
  defaultStatusId,
  onClose,
  onSaved,
}: {
  estimation: ReturnType<typeof useEstimation>;
  issue: ListedIssue | null;
  workspaceSelector: string;
  statusOptions: Array<{ value: string; label: string; type: IssueStatusType }>;
  defaultStatusId: string | undefined;
  onClose: () => void;
  onSaved: (createdId?: string) => Promise<void>;
}) {
  const { t } = useTranslation(["issue", "project"]);
  const { pending, failed, submit } = useFormRequest();
  const ability = useAbility();
  const [uploading, setUploading] = useState(false);
  const request = workspaceRequest(workspaceSelector);
  const fields = useCustomFieldForm(workspaceSelector, "ISSUE", !!issue);
  const [issueCreate] = useMutation(issueCreateMutation, { context: request });
  const [issueUpdate] = useMutation(issueUpdateMutation, { context: request });
  const [statusId, setStatusId] = useState(
    issue?.status.id ?? defaultStatusId ?? statusOptions[0]?.value,
  );
  const unstartedId = statusOptions.find(
    (option) => option.type === "UNSTARTED",
  )?.value;
  const [statusSelected, setStatusSelected] = useState(false);
  const [estimate, setEstimate] = useState(issue?.estimate ?? null);
  const choices = estimation.settings?.issueEstimationScale ?? [];
  const outsideScale = estimate != null && !choices.includes(estimate);
  const levels = outsideScale ? [estimate, ...choices] : choices;
  const [cycleId, setCycleId] = useState<string | null>();
  const statusType = statusOptions.find(
    (option) => option.value === statusId,
  )?.type;
  const [projectId, setProjectId] = useState(issue?.project?.id ?? "");
  const [parentId, setParentId] = useState<string | null>();
  const [assigneeId, setAssigneeId] = useState<string | null>();
  const [projectLoadFailed, setProjectLoadFailed] = useState(false);
  const projects = useQuery(projectChoicesQuery, {
    context: request,
    fetchPolicy: "no-cache",
  });
  const projectPage = projects.data?.projects;
  const projectOptions = [
    { value: "none", label: t("project:no_project") },
    ...(projectPage?.edges.map(({ node }) => ({
      value: node.id,
      label: node.name,
    })) ?? []),
  ];
  if (
    issue?.project &&
    !projectOptions.some(({ value }) => value === issue.project?.id)
  ) {
    projectOptions.push({ value: issue.project.id, label: issue.project.name });
  }

  async function loadMoreProjects(after: string) {
    setProjectLoadFailed(false);
    try {
      await projects.fetchMore({
        variables: { after },
        updateQuery: (previous, { fetchMoreResult }) => ({
          projects: {
            ...fetchMoreResult.projects,
            edges: [
              ...previous.projects.edges,
              ...fetchMoreResult.projects.edges,
            ],
          },
        }),
      });
    } catch {
      setProjectLoadFailed(true);
    }
  }
  const priority = usePriorityOptions();

  return (
    <InlineEditor
      pending={pending}
      dirty={
        uploading ||
        estimate !== (issue?.estimate ?? null) ||
        projectId !== (issue?.project?.id ?? "") ||
        (cycleId !== undefined && cycleId !== (issue?.cycle?.id ?? null)) ||
        (parentId !== undefined && parentId !== (issue?.parent?.id ?? null)) ||
        (assigneeId !== undefined &&
          assigneeId !== (issue?.assignee?.id ?? null))
      }
      className="max-w-2xl"
      onSubmit={(event) => {
        if (uploading || !fields.ready) {
          event.preventDefault();
          return;
        }
        void submit(event, async (values) => {
          const input = {
            title: formValue(values, "title"),
            description: formValue(values, "description") || null,
            ...(issue && issue.status.id === statusId
              ? {}
              : { statusId: formValue(values, "statusId") }),
            projectId: projectId || null,
            // Entering Backlog clears the assignment on the server. Keep the draft if the user changes back.
            cycleId: statusType === "BACKLOG" && cycleId ? undefined : cycleId,
            parentId: issue ? parentId : (parentId ?? null),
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
      <Card>
        <CardContent>
          <FieldSet disabled={pending}>
            <FieldLegend>{issue ? `#${issue.number}` : t("new")}</FieldLegend>
            <FormLayout>
              <FormLayoutItem>
                <Input
                  label={t("field.title")}
                  name="title"
                  required
                  maxLength={240}
                  defaultValue={issue?.title}
                />
              </FormLayoutItem>
              <FormLayoutItem>
                <MarkdownField
                  label={t("common:field.description")}
                  name="description"
                  initialValue={issue?.description ?? ""}
                  canUpload={ability.can("create", "WorkspaceFile")}
                  onUploading={setUploading}
                />
              </FormLayoutItem>
              <FormLayoutItem span="1/2">
                <Select<string>
                  label={t("common:field.status")}
                  name="statusId"
                  disabled={pending}
                  value={statusId}
                  onValueChange={(id) => {
                    if (id) {
                      setStatusSelected(true);
                      setStatusId(id);
                    }
                  }}
                  items={statusOptions.filter(
                    (option) =>
                      option.type !== "DUPLICATE" ||
                      option.value === issue?.status.id,
                  )}
                />
              </FormLayoutItem>
              <FormLayoutItem span="1/2">
                <Select<string>
                  label={priority.label}
                  name="priority"
                  disabled={pending}
                  defaultValue={String(issue?.priority ?? unsetPriority)}
                  items={priority.options}
                />
              </FormLayoutItem>
              {ability.can("read", "WorkspaceMember") && (
                <FormLayoutItem span="1/2">
                  <IssueAssigneeSelect
                    assignee={issue?.assignee}
                    onChange={setAssigneeId}
                  />
                </FormLayoutItem>
              )}
              {estimation.enabled && (
                <FormLayoutItem span="1/2">
                  <Select<string>
                    label={t("common:field.estimate")}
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
                  {outsideScale && (
                    <p className="text-muted-foreground text-xs">
                      {t("estimate.rescale")}
                    </p>
                  )}
                </FormLayoutItem>
              )}
              <FormLayoutItem span="1/2">
                <WorkspaceDateField
                  label={t("common:field.due_date")}
                  name="dueDate"
                  initialValue={issue?.dueDate}
                />
              </FormLayoutItem>
              <FormLayoutItem>
                <Select<string>
                  label={t("project:field")}
                  value={projectId || "none"}
                  onValueChange={(value) =>
                    setProjectId(value === "none" ? "" : (value ?? ""))
                  }
                  disabled={pending || projects.loading}
                  items={projectOptions}
                />
                {(projects.error || projectLoadFailed) && (
                  <p role="alert">{t("project:load_failed")}</p>
                )}
                {projectPage?.pageInfo.hasNextPage &&
                  projectPage.pageInfo.endCursor && (
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={pending || projects.loading}
                      onClick={() => {
                        const after = projectPage.pageInfo.endCursor;
                        if (after) void loadMoreProjects(after);
                      }}
                    >
                      {t("project:load_more")}
                    </Button>
                  )}
              </FormLayoutItem>
              {ability.can("read", "Cycle") && (
                <FormLayoutItem>
                  <CycleSelect
                    status={statusType}
                    previousStatus={issue?.status.type}
                    current={issue?.cycle}
                    value={cycleId}
                    onChange={(id) => {
                      if (
                        id &&
                        unstartedId &&
                        (statusType === "BACKLOG" ||
                          (!issue &&
                            !statusSelected &&
                            statusType === "TRIAGE"))
                      ) {
                        setStatusId(unstartedId);
                      }
                      setCycleId(id);
                    }}
                    disabled={pending}
                  />
                </FormLayoutItem>
              )}
              <FormLayoutItem>
                <IssueParentSelect
                  currentIssueId={issue?.id}
                  parent={issue?.parent}
                  disabled={pending}
                  onChange={setParentId}
                />
              </FormLayoutItem>
              {!issue && <CustomFieldInputs fields={fields} />}
            </FormLayout>
            {estimation.error && <p role="alert">{t("estimate.error")}</p>}
            {failed && <p role="alert">{t("save_failed")}</p>}
          </FieldSet>
        </CardContent>
        <CardFooter>
          <div className="flex gap-2">
            <Button
              type="submit"
              loading={pending}
              disabled={uploading || !fields.ready}
            >
              {t(issue ? "common:action.save" : "common:action.create")}
            </Button>
            <Button
              type="button"
              disabled={pending}
              variant="outline"
              onClick={onClose}
            >
              {t("common:action.cancel")}
            </Button>
          </div>
        </CardFooter>
      </Card>
    </InlineEditor>
  );
}
