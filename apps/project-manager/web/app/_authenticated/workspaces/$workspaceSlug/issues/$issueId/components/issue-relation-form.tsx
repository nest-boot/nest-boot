import { useMutation } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Select } from "@/components/thread-ui/select/index.js";
import { graphql } from "@/gql/index.js";
import { workspaceRequest } from "../../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context.js";
import { IssuePickerDialog } from "./issue-picker-dialog.js";
import { toDirectedRelationInput } from "./issue-relation-perspective.js";
import type { RelationPerspective } from "./issue-relation-perspective.js";
import type { IssueStatusType } from "@/gql/graphql.js";

export interface EditableRelationItem {
  id: string;
  label: string;
  perspectiveType: RelationPerspective;
  target: {
    id: string;
    number: number;
    title: string;
    status: {
      id: string;
      name: string;
      type: IssueStatusType;
    };
  };
}

const issueRelationCreateMutation = graphql(`
  mutation IssueRelationCreate($input: IssueRelationCreateInput!) {
    issueRelationCreate(input: $input) {
      id
    }
  }
`);

const issueRelationUpdateMutation = graphql(`
  mutation IssueRelationUpdate($id: ID!, $input: IssueRelationUpdateInput!) {
    issueRelationUpdate(id: $id, input: $input) {
      id
    }
  }
`);

export function IssueRelationForm({
  issueId,
  issueNumber,
  relation,
  onSaved,
  onDuplicate,
  onCancel,
}: {
  issueId: string;
  issueNumber: number;
  relation: EditableRelationItem | null;
  onSaved: () => Promise<void>;
  onDuplicate?: (relatedIssueId: string) => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useTranslation(["issue", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const [relationType, setRelationType] = useState<RelationPerspective>(
    relation?.perspectiveType ?? "BLOCKS",
  );

  const [issueRelationCreate] = useMutation(issueRelationCreateMutation, {
    context,
  });
  const [issueRelationUpdate] = useMutation(issueRelationUpdateMutation, {
    context,
  });
  const duplicate =
    !!onDuplicate ||
    relationType === "DUPLICATE" ||
    relationType === "DUPLICATED_BY";
  const title = onDuplicate
    ? t("triage.duplicate")
    : relation
      ? t("relation.edit")
      : t("relation.add");

  return (
    <IssuePickerDialog
      issueNumber={issueNumber}
      title={title}
      mode={relation || duplicate ? "single" : "multiple"}
      initial={relation?.target}
      errorLabel={t("relation.save_failed")}
      submitLabel={
        onDuplicate ? title : relation ? t("common:action.save") : undefined
      }
      onClose={onCancel}
      onChanged={onSaved}
      onPick={async (relatedIssueId) => {
        if (onDuplicate) return onDuplicate(relatedIssueId);
        const input = toDirectedRelationInput(
          issueId,
          relatedIssueId,
          relationType,
        );
        if (relation)
          await issueRelationUpdate({ variables: { id: relation.id, input } });
        else await issueRelationCreate({ variables: { input } });
      }}
    >
      {!onDuplicate && (
        <Select<RelationPerspective>
          label={t("relation.type")}
          value={relationType}
          onValueChange={(value) => {
            if (value) setRelationType(value);
          }}
          items={[
            { value: "BLOCKS", label: t("relation.blocks") },
            { value: "BLOCKED_BY", label: t("relation.blocked_by") },
            { value: "RELATED", label: t("relation.related") },
            { value: "DUPLICATE", label: t("relation.duplicate") },
            {
              value: "DUPLICATED_BY",
              label: t("relation.duplicated_by"),
            },
          ]}
        />
      )}
      {duplicate && (
        <p className="text-muted-foreground text-sm">
          {t("triage.transfer_attachments")}
        </p>
      )}
    </IssuePickerDialog>
  );
}
