import { createFileRoute, redirect } from "@tanstack/react-router";
import { t } from "i18next";
import { useMutation, useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { PageLayoutSection } from "@/components/thread-ui/page-layout/index.js";
import { QueryLoading, QueryReadError } from "@/components/query-feedback.js";

import { SaveBar } from "@/components/form/save-bar.js";
import { List, ListSelect } from "@/components/thread-ui/list/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { IssueSuggestionMode } from "@/gql/graphql.js";
import { getFormChanges } from "@/lib/form-changes.js";
import { SettingsToggle } from "../settings-toggle.js";
import { useSettingsForm } from "../use-settings-form.js";
import { triageFields } from "../triage-fields.js";
import { SettingsPage } from "../settings-page.js";
import { workspaceRequest } from "../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { useSuggestionTypeLabels } from "../../issues/components/use-suggestion-type-labels.js";
import type { WorkspaceTriageSettingsQuery } from "@/gql/graphql.js";

const query = graphql(`
  query WorkspaceTriageSettings {
    currentWorkspace {
      id
      settings {
        triageEnabled
        triageRequirePriority
        triageIntelligenceAssigneeMode
        triageIntelligenceProjectMode
        triageIntelligenceLabelMode
        triageIntelligenceRelatedIssueMode
        triageIntelligenceSimilarIssueMode
      }
    }
  }
`);

const update = graphql(`
  mutation WorkspaceTriageUpdate($input: WorkspaceSettingsUpdateInput!) {
    workspaceSettingsUpdate(input: $input) {
      settings {
        triageEnabled
        triageRequirePriority
      }
    }
  }
`);

type Settings = NonNullable<
  WorkspaceTriageSettingsQuery["currentWorkspace"]
>["settings"];

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/settings/triage/",
)({
  beforeLoad: ({ context, params }) => {
    if (!context.ability.can("read", "Cycle"))
      throw redirect({
        to: "/workspaces/$workspaceSlug/settings",
        params,
        replace: true,
      });
    return { title: t("issue:triage_settings.title") };
  },
  component: SettingsRoute,
});
function SettingsRoute() {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  return (
    <SettingsPage
      title={t("triage_settings.title")}
      description={t("triage_settings.hint")}
    >
      <TriageSettings key={workspace.id} />
    </SettingsPage>
  );
}
function TriageSettings() {
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const { data, error, refetch } = useQuery(query, {
    context,
    fetchPolicy: "no-cache",
  });
  if (error || data?.currentWorkspace?.id !== workspace.id)
    return (
      <PageLayoutSection>
        {error ? <QueryReadError retry={refetch} /> : <QueryLoading />}
      </PageLayoutSection>
    );
  return (
    <TriageForm settings={data.currentWorkspace.settings} refresh={refetch} />
  );
}
function TriageForm({
  settings,
  refresh,
}: {
  settings: Settings;
  refresh: () => Promise<unknown>;
}) {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const [save] = useMutation(update, {
    context: workspaceRequest(workspace.slug),
  });
  const ability = useAbility();
  const writable = ability.can("write", "Cycle");
  const labels = useSuggestionTypeLabels();
  const form = useSettingsForm({
    defaultValues: settings,
    writable,
    changes: (values) =>
      getFormChanges(
        settings,
        values.triageEnabled
          ? values
          : {
              ...values,
              triageRequirePriority: settings.triageRequirePriority,
            },
      ),
    save: (input) => save({ variables: { input } }),
    refresh,
    saved: t("triage_settings.saved"),
    failed: t("triage_settings.failed"),
  });
  const { values, pending, failed, dirty } = form;
  const descriptions = {
    ASSIGNEE: t("triage_intelligence.details.assignee"),
    PROJECT: t("triage_intelligence.details.project"),
    LABEL: t("triage_intelligence.details.labels"),
    RELATED_ISSUE: t("triage_intelligence.details.related"),
    SIMILAR_ISSUE: t("triage_intelligence.details.duplicates"),
  };
  const modes = [
    {
      value: IssueSuggestionMode.DISABLED,
      label: t("triage_intelligence.disabled"),
    },
    {
      value: IssueSuggestionMode.SUGGEST,
      label: t("triage_intelligence.suggest"),
    },
    {
      value: IssueSuggestionMode.AUTO_APPLY,
      label: t("triage_intelligence.auto_apply"),
    },
  ];

  return (
    <>
      <form id={form.formId} className="contents" onSubmit={form.onSubmit}>
        <PageLayoutSection>
          <Card>
            <CardContent>
              <div className="divide-y">
                <SettingsToggle
                  label={t("triage.enable")}
                  hint={t("triage_settings.enable_hint")}
                  checked={values.triageEnabled}
                  disabled={
                    !writable || pending || !ability.can("write", "IssueStatus")
                  }
                  onChange={(enabled) =>
                    form.setFieldValue("triageEnabled", enabled)
                  }
                />
                <SettingsToggle
                  label={t("triage_settings.priority")}
                  hint={t("triage_settings.priority_hint")}
                  checked={values.triageRequirePriority}
                  disabled={!writable || pending || !values.triageEnabled}
                  onChange={(required) =>
                    form.setFieldValue("triageRequirePriority", required)
                  }
                />
              </div>
              {settings.triageEnabled && !values.triageEnabled && (
                <p role="status" className="text-muted-foreground mt-3 text-sm">
                  {t("triage_settings.disable_hint")}
                </p>
              )}
            </CardContent>
          </Card>
        </PageLayoutSection>
        <PageLayoutSection
          title={t("triage_intelligence.title")}
          description={t("triage_intelligence.hint")}
        >
          <Card flush>
            <List aria-label={t("triage_intelligence.title")}>
              {triageFields.map(([type, key, Icon]) => (
                <ListSelect<IssueSuggestionMode>
                  key={key}
                  icon={<Icon />}
                  label={labels[type]}
                  description={descriptions[type]}
                  items={modes}
                  value={values[key]}
                  disabled={!writable || pending}
                  onValueChange={(value) => {
                    if (value) form.setFieldValue(key, value);
                  }}
                />
              ))}
            </List>
          </Card>
        </PageLayoutSection>
        {dirty && failed && <p role="alert">{t("triage_settings.failed")}</p>}
      </form>
      <SaveBar form={form} />
    </>
  );
}
