import { createFileRoute, redirect } from "@tanstack/react-router";
import { t } from "i18next";
import { useMutation, useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { PageLayoutSection } from "@/components/thread-ui/page-layout/index.js";
import { QueryLoading, QueryReadError } from "@/components/query-feedback.js";

import { SaveBar } from "@/components/form/save-bar.js";
import { List, ListSelect } from "@/components/thread-ui/list/index.js";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { IssueSuggestionMode } from "@/gql/graphql";
import { getFormChanges } from "@/lib/form-changes";
import { useSettingsForm } from "../use-settings-form.js";
import { triageFields } from "../triage-fields.js";
import { SettingsPage } from "../settings-page.js";
import { workspaceRequest } from "../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";
import { useSuggestionTypeLabels } from "../../issues/components/use-suggestion-type-labels";

const query = graphql(`
  query TriageIntelligenceSettings {
    currentWorkspace {
      id
      settings {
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
  mutation WorkspaceTriageIntelligenceUpdate(
    $input: WorkspaceSettingsUpdateInput!
  ) {
    workspaceSettingsUpdate(input: $input) {
      settings {
        triageIntelligenceAssigneeMode
      }
    }
  }
`);

type Modes = Record<(typeof triageFields)[number][1], IssueSuggestionMode>;

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/settings/triage-intelligence/",
)({
  beforeLoad: ({ context, params }) => {
    if (!context.ability.can("read", "Cycle"))
      throw redirect({
        to: "/workspaces/$workspaceSlug/settings",
        params,
        replace: true,
      });
    return { title: t("issue:triage_intelligence.title") };
  },
  component: SettingsRoute,
});
function SettingsRoute() {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  return (
    <SettingsPage
      title={t("triage_intelligence.title")}
      description={t("triage_intelligence.hint")}
    >
      <TriageIntelligenceSettings key={workspace.id} />
    </SettingsPage>
  );
}
function TriageIntelligenceSettings() {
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
    <TriageIntelligenceForm
      settings={data.currentWorkspace.settings}
      refresh={refetch}
    />
  );
}
function TriageIntelligenceForm({
  settings,
  refresh,
}: {
  settings: Modes;
  refresh: () => Promise<unknown>;
}) {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const [save] = useMutation(update, {
    context: workspaceRequest(workspace.slug),
  });
  const writable = useAbility().can("write", "Cycle");
  const labels = useSuggestionTypeLabels();
  const { form, values, pending, failed, dirty, onSubmit } = useSettingsForm({
    defaultValues: settings,
    writable,
    changes: (values) => getFormChanges(settings, values),
    save: (input) => save({ variables: { input } }),
    refresh,
    saved: t("triage_intelligence.saved"),
    failed: t("triage_intelligence.failed"),
  });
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
      <PageLayoutSection>
        <Card>
          <CardContent>
            <form
              id="triage-intelligence-settings"
              className="grid gap-4"
              onSubmit={onSubmit}
            >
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
              {dirty && failed && (
                <p role="alert">{t("triage_intelligence.failed")}</p>
              )}
            </form>
          </CardContent>
        </Card>
      </PageLayoutSection>
      <SaveBar
        form="triage-intelligence-settings"
        dirty={dirty}
        pending={pending}
        onDiscard={() => form.reset()}
      />
    </>
  );
}
