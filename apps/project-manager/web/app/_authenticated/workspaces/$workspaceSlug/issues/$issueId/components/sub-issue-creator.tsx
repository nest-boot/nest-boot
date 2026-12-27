import { useMutation, useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { Input } from "@/components/thread-ui/input";
import { Select } from "@/components/thread-ui/select";
import { FieldSet } from "@/components/thread-ui/field/index.js";
import { graphql } from "@/gql";
import { CustomFieldInputs } from "../../../components/custom-field-inputs";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context";
import { useCustomFieldForm } from "../../../hooks/use-custom-field-form";
import { useIssueStatusName } from "../../components/use-issue-status-name";

const workspaceIssueStatusesForSubIssueQuery = graphql(`
  query SubIssueWorkspaceIssueStatuses {
    selectedWorkspace {
      id
      issueStatuses(first: 100) {
        edges {
          node {
            id
            type
            name
          }
        }
      }
    }
  }
`);

const subIssueCreateMutation = graphql(`
  mutation SubIssueCreate($input: IssueCreateInput!) {
    issueCreate(input: $input) {
      id
    }
  }
`);

export function SubIssueCreator({
  parentId,
  onCreated,
  onCancel,
}: {
  parentId: string;
  onCreated: () => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useTranslation(["issue", "common"]);
  const statusName = useIssueStatusName();
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const fields = useCustomFieldForm(workspace.slug, "ISSUE", false);
  const { pending, failed, submit } = useFormRequest();
  const [subIssueCreate] = useMutation(subIssueCreateMutation, { context });
  const workspaceIssueStatuses = useQuery(
    workspaceIssueStatusesForSubIssueQuery,
    {
      context,
      fetchPolicy: "no-cache",
    },
  );
  const statuses =
    workspaceIssueStatuses.data?.selectedWorkspace?.issueStatuses.edges.map(
      ({ node }) => node,
    ) ?? [];
  const statusOptions = statuses.map((status) => ({
    value: status.id,
    label: statusName(status),
  }));
  const defaultStatusId =
    statuses.find(({ type }) => type === "TRIAGE")?.id ??
    statuses.find(({ type }) => type === "BACKLOG")?.id ??
    statusOptions[0]?.value;

  return (
    <form
      className="border-b pb-3"
      onSubmit={(event) => {
        if (!fields.ready) {
          event.preventDefault();
          return;
        }
        void submit(event, async (values) => {
          const customFields = fields.validateAndCollectValues(values);
          if (!customFields) return;
          await subIssueCreate({
            variables: {
              input: {
                title: formValue(values, "title"),
                statusId: formValue(values, "statusId"),
                parentId,
                customFields,
              },
            },
          });
          await onCreated();
        });
      }}
    >
      <FieldSet disabled={pending || workspaceIssueStatuses.loading}>
        <FormLayout>
          <FormLayoutItem>
            <Input
              label={t("sub_issue.field_title")}
              name="title"
              required
              maxLength={240}
            />
          </FormLayoutItem>
          {statusOptions.length > 0 && (
            <FormLayoutItem>
              <Select<string>
                label={t("common:field.status")}
                name="statusId"
                defaultValue={defaultStatusId}
                items={statusOptions}
              />
            </FormLayoutItem>
          )}
          <CustomFieldInputs fields={fields} />
          {failed && (
            <FormLayoutItem>
              <p role="alert">{t("sub_issue.save_failed")}</p>
            </FormLayoutItem>
          )}
          <FormLayoutItem>
            <div className="flex gap-2">
              <Button
                type="submit"
                disabled={
                  pending || statusOptions.length === 0 || !fields.ready
                }
              >
                {t("common:action.create")}
              </Button>
              <Button type="button" variant="outline" onClick={onCancel}>
                {t("common:action.cancel")}
              </Button>
            </div>
          </FormLayoutItem>
        </FormLayout>
      </FieldSet>
    </form>
  );
}
