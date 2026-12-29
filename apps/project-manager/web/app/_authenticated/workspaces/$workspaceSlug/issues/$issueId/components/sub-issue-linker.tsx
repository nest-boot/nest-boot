import { useMutation } from "@apollo/client/react";
import { useTranslation } from "react-i18next";

import { workspaceRequest } from "../../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context.js";
import { subIssueParentMutation } from "./use-sub-issue-actions.js";
import { IssuePickerDialog } from "./issue-picker-dialog.js";

interface SubIssueDialogProps {
  parentId: string;
  parentNumber: number;
  onChanged: () => Promise<void>;
  onClose: () => void;
}

export function SubIssueLinker({
  parentId,
  parentNumber,
  onChanged,
  onClose,
}: SubIssueDialogProps) {
  const { t } = useTranslation("issue");
  const [attach] = useMutation(subIssueParentMutation, {
    context: workspaceRequest(useSelectedWorkspaceContext().slug),
  });
  return (
    <IssuePickerDialog
      title={t("sub_issue.link_title")}
      issueNumber={parentNumber}
      mode="multiple"
      unparented
      errorLabel={t("sub_issue.save_failed")}
      onPick={async (id) => {
        await attach({ variables: { id, input: { parentId } } });
      }}
      onChanged={onChanged}
      onClose={onClose}
    />
  );
}
