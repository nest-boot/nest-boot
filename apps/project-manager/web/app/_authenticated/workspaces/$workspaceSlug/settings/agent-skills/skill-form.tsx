import { useMutation } from "@apollo/client/react";
import { useForm } from "@tanstack/react-form";
import { useTranslation } from "react-i18next";
import { SaveBar } from "@/components/form/save-bar.js";
import { FormDialog } from "@/components/form/form-dialog.js";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { Checkbox } from "@/components/thread-ui/checkbox/index.js";
import {
  Field,
  FieldLabel,
  FieldSet,
} from "@/components/thread-ui/field/index.js";
import {
  FormLayout,
  FormLayoutItem,
} from "@/components/thread-ui/form-layout/index.js";
import { Input } from "@/components/thread-ui/input/index.js";
import { Textarea } from "@/components/thread-ui/textarea/index.js";
import { toast } from "@/components/thread-ui/toast/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { usePageForm } from "@/hooks/use-page-form.js";
import { defaultFormOptions } from "@/lib/form.js";
import { getFormChanges } from "@/lib/form-changes.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { workspaceRequest } from "../../components/workspace-form.js";
import { useAuthWorkspaceMemberContext } from "../../contexts/auth-workspace-member-context.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import type { WorkspaceAgentSkillQuery } from "@/gql/graphql.js";

const createSkill = graphql(`
  mutation AgentSkillCreate($input: AgentSkillCreateInput!) {
    agentSkillCreate(input: $input) {
      id
    }
  }
`);
const updateSkill = graphql(`
  mutation AgentSkillUpdate($id: ID!, $input: AgentSkillUpdateInput!) {
    agentSkillUpdate(id: $id, input: $input) {
      id
    }
  }
`);

type Props = { saved: () => Promise<void> } & (
  | {
      skill: NonNullable<WorkspaceAgentSkillQuery["agentSkill"]>;
      close?: never;
    }
  | { skill?: never; close: () => void }
);

export function SkillForm({ skill, close, saved }: Props) {
  const { t } = useTranslation(["agent", "common"]);
  const context = workspaceRequest(useSelectedWorkspaceContext().slug);
  const member = useAuthWorkspaceMemberContext();
  const ability = useAbility();
  const canShare = ability.can("manage", "AgentSkill");
  const writable = skill
    ? ability.can("update", "AgentSkill") &&
      (skill.member ? skill.member.id === member.id : canShare)
    : ability.can("create", "AgentSkill");
  const [create] = useMutation(createSkill, { context });
  const [update] = useMutation(updateSkill, { context });
  const defaults = {
    title: skill?.title ?? "",
    name: skill?.name ?? "",
    description: skill?.description ?? "",
    instructions: skill?.instructions ?? "",
    shared: !!skill && !skill.member,
  };
  const changes = (values: typeof defaults) => getFormChanges(defaults, values);
  const api = useForm({
    ...defaultFormOptions,
    defaultValues: defaults,
    onSubmit: async ({ value, formApi }) => {
      if (!writable) return;
      try {
        if (skill) {
          const input = changes(value);
          if (!Object.keys(input).length) return;
          await update({ variables: { id: skill.id, input } });
        } else {
          await create({ variables: { input: value } });
        }
      } catch {
        formApi.setErrorMap({
          onSubmit: { form: t("skills.save_failed"), fields: {} },
        });
        return;
      }
      toast.add({ type: "success", title: t("skills.saved") });
      await refreshAfterMutation(saved, { retryInPage: true });
    },
  });
  const form = usePageForm(api, { changes, writable });
  const { values, pending, failed } = form;
  const fields = (
    <FieldSet disabled={pending}>
      <FormLayout>
        <FormLayoutItem span="1/2">
          <Input
            name="title"
            label={t("common:field.title")}
            value={values.title}
            readOnly={!writable}
            onChange={(event) =>
              form.setFieldValue("title", event.target.value)
            }
            maxLength={240}
            required
          />
        </FormLayoutItem>
        <FormLayoutItem span="1/2">
          <Input
            name="name"
            label={t("common:field.slug")}
            description={t("skills.name_hint")}
            value={values.name}
            readOnly={!writable}
            onChange={(event) => form.setFieldValue("name", event.target.value)}
            maxLength={64}
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            required
          />
        </FormLayoutItem>
        <FormLayoutItem>
          <Textarea
            name="description"
            label={t("common:field.description")}
            value={values.description}
            readOnly={!writable}
            onChange={(event) =>
              form.setFieldValue("description", event.target.value)
            }
            maxLength={1024}
            required
          />
        </FormLayoutItem>
        <FormLayoutItem>
          <Textarea
            name="instructions"
            label={t("skills.instructions")}
            value={values.instructions}
            readOnly={!writable}
            onChange={(event) =>
              form.setFieldValue("instructions", event.target.value)
            }
            maxLength={20000}
            required
          />
        </FormLayoutItem>
        {canShare && (
          <FormLayoutItem>
            <Field orientation="horizontal">
              <Checkbox
                id="skill-shared"
                checked={values.shared}
                disabled={pending || !writable}
                onCheckedChange={(checked) =>
                  form.setFieldValue("shared", checked)
                }
              />
              <FieldLabel htmlFor="skill-shared">
                {t("skills.share")}
              </FieldLabel>
            </Field>
          </FormLayoutItem>
        )}
        {failed && (
          <FormLayoutItem>
            <p role="alert">{t("skills.save_failed")}</p>
          </FormLayoutItem>
        )}
      </FormLayout>
    </FieldSet>
  );
  if (close)
    return (
      <FormDialog
        title={t("skills.new")}
        size="xl"
        pending={pending}
        dirty={form.dirty}
        disabled={!writable}
        submitLabel={t("common:action.create")}
        onSubmit={form.onSubmit}
        onCancel={close}
      >
        {fields}
      </FormDialog>
    );
  return (
    <>
      <form id={form.formId} onSubmit={form.onSubmit}>
        <Card>
          <CardContent>{fields}</CardContent>
        </Card>
      </form>
      {writable && <SaveBar form={form} />}
    </>
  );
}
