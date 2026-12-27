import { createFileRoute, redirect } from "@tanstack/react-router";
import { t } from "i18next";
import { useMutation } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { CircleGauge } from "lucide-react";
import { List, ListSelect } from "@/components/thread-ui/list/index.js";
import { PageLayoutSection } from "@/components/thread-ui/page-layout/index.js";
import { QueryLoading, QueryReadError } from "@/components/query-feedback.js";
import { SaveBar } from "@/components/form/save-bar.js";
import { getFormChanges } from "@/lib/form-changes.js";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { IssueEstimationType } from "@/gql/graphql";
import { useSettingsForm } from "../use-settings-form.js";
import { useEstimateScales } from "../estimate-scales.js";
import { SettingsToggle } from "../settings-toggle.js";
import { SettingsPage } from "../settings-page.js";
import { workspaceRequest } from "../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";
import { useEstimation } from "../../issues/components/use-estimation";

const update = graphql(`
  mutation UpdateEstimation($input: WorkspaceSettingsUpdateInput!) {
    workspaceSettingsUpdate(input: $input) {
      settings {
        issueEstimationType
      }
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/settings/estimates/",
)({
  beforeLoad: ({ context, params }) => {
    if (!context.ability.can("read", "Cycle"))
      throw redirect({
        to: "/workspaces/$workspaceSlug/settings",
        params,
        replace: true,
      });
    return { title: t("issue:estimate.settings") };
  },
  component: SettingsRoute,
});
function SettingsRoute() {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  return (
    <SettingsPage
      title={t("estimate.settings")}
      description={t("estimate.description")}
    >
      <EstimationSettings key={workspace.id} />
    </SettingsPage>
  );
}
function EstimationSettings() {
  const { t } = useTranslation("issue");
  const { settings, error, refetch } = useEstimation();
  const writable = useAbility().can("write", "Cycle");
  if (error || !settings)
    return (
      <PageLayoutSection>
        {error ? (
          <QueryReadError title={t("estimate.load_failed")} retry={refetch} />
        ) : (
          <QueryLoading />
        )}
      </PageLayoutSection>
    );
  return (
    <EstimationForm settings={settings} writable={writable} refresh={refetch} />
  );
}

function EstimationForm({
  settings,
  writable,
  refresh,
}: {
  settings: NonNullable<ReturnType<typeof useEstimation>["settings"]>;
  writable: boolean;
  refresh: () => Promise<unknown>;
}) {
  const { t } = useTranslation("issue");
  const { slug } = useSelectedWorkspaceContext();
  const [save] = useMutation(update, { context: workspaceRequest(slug) });
  const {
    issueEstimationType,
    issueEstimationAllowZero,
    issueEstimationExtended,
    defaultIssueEstimate,
  } = settings;
  const defaults = {
    issueEstimationType,
    issueEstimationAllowZero,
    issueEstimationExtended,
    defaultIssueEstimate,
  };
  const { form, values, pending, failed, dirty, onSubmit } = useSettingsForm({
    defaultValues: defaults,
    writable,
    changes: (values) => getFormChanges(defaults, values),
    save: (input) => save({ variables: { input } }),
    refresh,
    saved: t("estimate.saved"),
    failed: t("estimate.save_failed"),
  });
  const type = values.issueEstimationType;
  const enabled = type !== IssueEstimationType.NOT_USED;
  const scales = useEstimateScales();
  const examples = {
    [IssueEstimationType.NOT_USED]: t("estimate.count_issues"),
    [IssueEstimationType.LINEAR]: "1, 2, 3, 4, 5",
    [IssueEstimationType.EXPONENTIAL]: "1, 2, 4, 8, 16",
    [IssueEstimationType.FIBONACCI]: "1, 2, 3, 5, 8",
    [IssueEstimationType.T_SHIRT]: "XS, S, M, L, XL",
  };
  const disabled = !writable || pending;

  return (
    <>
      <PageLayoutSection>
        <Card>
          <CardContent>
            <form id="estimation-form" onSubmit={onSubmit}>
              <List aria-label={t("estimate.settings")}>
                <ListSelect<IssueEstimationType>
                  icon={<CircleGauge />}
                  label={t("estimate.scale")}
                  description={
                    enabled
                      ? t("estimate.examples", { values: examples[type] })
                      : examples[type]
                  }
                  value={type}
                  disabled={disabled}
                  onValueChange={(value) => {
                    if (!value) return;
                    if (value === IssueEstimationType.NOT_USED) form.reset();
                    form.setFieldValue("issueEstimationType", value);
                  }}
                  items={Object.entries(scales).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                />
              </List>
            </form>
          </CardContent>
        </Card>
        {enabled && type !== settings.issueEstimationType && (
          <p role="note" className="px-4 text-sm">
            {t("estimate.hint")}
          </p>
        )}
      </PageLayoutSection>
      {enabled && (
        <PageLayoutSection title={t("estimate.rules")}>
          <Card>
            <CardContent>
              <div className="divide-y">
                <SettingsToggle
                  label={t("estimate.zero")}
                  hint={t("estimate.zero_hint")}
                  checked={values.issueEstimationAllowZero}
                  disabled={disabled}
                  onChange={(value) =>
                    form.setFieldValue("issueEstimationAllowZero", value)
                  }
                />
                <SettingsToggle
                  label={t("estimate.extended")}
                  hint={t("estimate.extended_hint")}
                  checked={values.issueEstimationExtended}
                  disabled={disabled}
                  onChange={(value) =>
                    form.setFieldValue("issueEstimationExtended", value)
                  }
                />
                <SettingsToggle
                  label={t("estimate.default")}
                  hint={t("estimate.default_hint")}
                  checked={values.defaultIssueEstimate === 1}
                  disabled={disabled}
                  onChange={(checked) =>
                    form.setFieldValue("defaultIssueEstimate", checked ? 1 : 0)
                  }
                />
              </div>
            </CardContent>
          </Card>
        </PageLayoutSection>
      )}
      {dirty && failed && (
        <p role="alert" className="text-destructive col-span-full text-sm">
          {t("estimate.save_failed")}
        </p>
      )}
      <SaveBar
        form="estimation-form"
        dirty={dirty}
        pending={pending}
        onDiscard={() => form.reset()}
      />
    </>
  );
}
