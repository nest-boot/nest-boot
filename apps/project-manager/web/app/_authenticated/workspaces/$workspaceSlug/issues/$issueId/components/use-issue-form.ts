import { useMutation } from "@apollo/client/react";
import { useForm } from "@tanstack/react-form";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { usePageForm } from "@/hooks/use-page-form.js";
import { defaultFormOptions } from "@/lib/form.js";
import { getFormChanges } from "@/lib/form-changes.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { markdownMaxLength } from "../../../components/markdown-image-upload.js";
import { labelChanges } from "../../../components/label-selection.js";
import { workspaceRequest } from "../../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context.js";
import { issueUpdateMutation } from "../../components/issue-editor.js";
import type { useIssueStatusOptions } from "../../components/use-issue-status-options.js";
import type { AttachmentFile } from "../../../components/attachment-list.js";
import type { Label } from "../../../hooks/use-label-catalog.js";
import type { IssueDetailsQuery } from "@/gql/graphql.js";

function issueValues(issue?: IssueDetailsQuery["issue"]) {
  return {
    title: issue?.title ?? "",
    description: issue?.description ?? null,
    statusId: issue?.status.id ?? "",
    priority: issue?.priority ?? null,
    estimate: issue?.estimate ?? null,
    assigneeId: issue?.assignee?.id ?? null,
    projectId: issue?.project?.id ?? null,
    parentId: issue?.parent?.id ?? null,
    cycleId: issue?.cycle?.id ?? null,
    dueDate: issue?.dueDate ?? null,
  };
}

type Values = ReturnType<typeof issueValues>;
const defaultValues: {
  edits: Partial<Values>;
  addedFiles: Array<AttachmentFile>;
  removedFiles: Array<string>;
  additions: Array<Label>;
  removals: Array<string>;
} = {
  edits: {},
  additions: [],
  removals: [],
  addedFiles: [],
  removedFiles: [],
};

export function useIssueForm(
  issue: IssueDetailsQuery["issue"] | undefined,
  writable: boolean,
  refresh: () => Promise<void>,
  {
    statusOptions,
    workspaceIssueStatuses,
  }: ReturnType<typeof useIssueStatusOptions>,
) {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const [uploading, setUploading] = useState(false);
  const [update] = useMutation(issueUpdateMutation, {
    context: workspaceRequest(workspace.slug),
  });
  const options = statusOptions.filter(
    (option) =>
      option.value === issue?.status.id ||
      (option.type !== "DUPLICATE" &&
        (option.type !== "TRIAGE" ||
          workspace.workflowSettings?.triageEnabled)),
  );
  const baseline = issueValues(issue);
  const status = (values: Values) =>
    options.find((option) => option.value === values.statusId)?.type ??
    issue?.status.type;
  function missingPriority(values: Values) {
    return (
      workspace.workflowSettings?.triageEnabled &&
      workspace.workflowSettings.triageRequirePriority &&
      issue?.status.type === "TRIAGE" &&
      status(values) !== "TRIAGE" &&
      status(values) !== "CANCELED" &&
      values.priority === null
    );
  }

  const attached = issue?.attachments?.edges.map(({ node }) => node.file) ?? [];
  function changeFiles(files: Array<AttachmentFile>) {
    api.setFieldValue(
      "addedFiles",
      files.filter((f) => !attached.some((a) => a.id === f.id)),
    );
    api.setFieldValue(
      "removedFiles",
      attached
        .filter((a) => !files.some((f) => f.id === a.id))
        .map((a) => a.id),
    );
  }

  // Related actions refetch this same issue. Overlay only edited fields on the latest read.
  const assigned = issue?.labels?.edges.map(({ node }) => node) ?? [];
  function selectedLabels({ additions, removals }: typeof defaultValues) {
    const selected = new Map(assigned.map((label) => [label.id, label]));
    for (const label of additions) selected.set(label.id, label);
    for (const id of removals) selected.delete(id);
    return [...selected.values()];
  }
  function changes(draft: typeof defaultValues) {
    const { edits } = draft;
    const current = { ...baseline, ...edits };
    const input = {
      ...getFormChanges(baseline, current),
      ...(draft.addedFiles.length && {
        attachmentFileIdsToAdd: draft.addedFiles.map((f) => f.id),
      }),
      ...(draft.removedFiles.length && {
        attachmentFileIdsToRemove: draft.removedFiles,
      }),
    };
    if (status(current) === "BACKLOG" && input.cycleId) delete input.cycleId;
    if (!issue?.labels) return input;
    const { labelIdsToAdd, labelIdsToRemove } = labelChanges(
      assigned,
      selectedLabels(draft),
    );
    return {
      ...input,
      ...(labelIdsToAdd.length && { labelIdsToAdd }),
      ...(labelIdsToRemove.length && { labelIdsToRemove }),
    };
  }
  const api = useForm({
    ...defaultFormOptions,
    defaultValues,
    onSubmit: async ({ value, formApi }) => {
      const input = changes(value);
      if (
        !writable ||
        !issue ||
        uploading ||
        (value.edits.description?.length ?? 0) > markdownMaxLength ||
        missingPriority({ ...baseline, ...value.edits }) ||
        !Object.keys(input).length
      )
        return;
      try {
        await update({ variables: { id: issue.id, input } });
      } catch {
        formApi.setErrorMap({
          onSubmit: { form: t("save_failed"), fields: {} },
        });
        return;
      }
      await refreshAfterMutation(refresh, { retryInPage: true });
      formApi.reset();
    },
  });
  const form = usePageForm(api, { changes, writable });
  const values = { ...baseline, ...form.values.edits };
  const statusType = status(values);
  function change(next: Partial<Values>) {
    const edits = getFormChanges(baseline, {
      ...baseline,
      ...api.state.values.edits,
      ...next,
    });
    api.setFieldValue("edits", edits);
  }
  function changeLabels(labels: Array<Label>) {
    const { labelIdsToAdd, labelIdsToRemove } = labelChanges(assigned, labels);
    api.setFieldValue(
      "additions",
      labels.filter((label) => labelIdsToAdd.includes(label.id)),
    );
    api.setFieldValue("removals", labelIdsToRemove);
  }
  function assignCycle(cycleId: string | null) {
    const todo = options.find((option) => option.type === "UNSTARTED");
    if (cycleId && statusType === "BACKLOG" && todo)
      change({ cycleId, statusId: todo.value });
    else change({ cycleId });
  }
  return {
    form,
    values,
    change,
    assignCycle,
    files: [
      ...attached.filter((f) => !form.values.removedFiles.includes(f.id)),
      ...form.values.addedFiles,
    ],
    changeFiles,
    labels: selectedLabels(form.values),
    changeLabels,
    uploading,
    setUploading,
    options,
    workspaceIssueStatuses,
    statusType,
    missingPriority: missingPriority(values),
  };
}
