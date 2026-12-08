import { useMutation, useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { Input } from "@/components/thread-ui/input";
import { Select } from "@/components/thread-ui/select";
import { FieldSet } from "@/components/ui/field";
import { graphql } from "@/gql";
import { CustomFieldInputs } from "../../../components/custom-field-inputs";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context";
import { useCustomFieldForm } from "../../../hooks/use-custom-field-form";
import { useIssueStateName } from "../../components/use-issue-state-name";

const workspaceStatesForSubIssueQuery = graphql(`
  query SubIssueWorkspaceStates {
    selectedWorkspace {
      id
      states(first: 100) {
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

const createSubIssueMutation = graphql(`
  mutation CreateSubIssue($input: CreateIssueInput!) {
    createIssue(input: $input) {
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
  const stateName = useIssueStateName();
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const fields = useCustomFieldForm(workspace.slug, "ISSUE", false);
  const { pending, failed, submit } = useFormRequest();
  const [create] = useMutation(createSubIssueMutation, { context });
  const workspaceStates = useQuery(workspaceStatesForSubIssueQuery, {
    context,
    fetchPolicy: "no-cache",
  });
  const states =
    workspaceStates.data?.selectedWorkspace?.states.edges.map(
      ({ node }) => node,
    ) ?? [];
  const stateOptions = states.map((state) => ({
    value: state.id,
    label: stateName(state),
  }));
  const defaultStateId =
    states.find(({ type }) => type === "UNSTARTED")?.id ??
    stateOptions[0]?.value;

  return (
    <form
      className="rounded-md border p-3"
      onSubmit={(event) => {
        if (!fields.ready) {
          event.preventDefault();
          return;
        }
        void submit(event, async (values) => {
          const customFields = fields.validateAndCollectValues(values);
          if (!customFields) return;
          await create({
            variables: {
              input: {
                title: formValue(values, "title"),
                stateId: formValue(values, "stateId"),
                parentId,
                priority: 0,
                customFields,
              },
            },
          });
          await onCreated();
        });
      }}
    >
      <FieldSet disabled={pending || workspaceStates.loading}>
        <FormLayout>
          <FormLayoutItem>
            <Input
              label={t("sub_issue_title")}
              name="title"
              required
              maxLength={240}
            />
          </FormLayoutItem>
          {stateOptions.length > 0 && (
            <FormLayoutItem>
              <Select<string>
                label={t("status")}
                name="stateId"
                defaultValue={defaultStateId}
                items={stateOptions}
              />
            </FormLayoutItem>
          )}
          <CustomFieldInputs fields={fields} />
          {failed && (
            <FormLayoutItem>
              <p role="alert">{t("sub_issue_save_failed")}</p>
            </FormLayoutItem>
          )}
          <FormLayoutItem>
            <div className="flex gap-2">
              <Button
                type="submit"
                disabled={pending || stateOptions.length === 0 || !fields.ready}
              >
                {t("common:action.save")}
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
