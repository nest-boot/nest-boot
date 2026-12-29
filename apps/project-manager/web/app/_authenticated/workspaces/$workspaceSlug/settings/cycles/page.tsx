import { useQuery } from "@apollo/client/react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { t } from "i18next";
import { useTranslation } from "react-i18next";
import { PageLayoutSection } from "@/components/thread-ui/page-layout/index.js";
import { QueryLoading, QueryReadError } from "@/components/query-feedback.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { workspaceRequest } from "../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { SettingsPage } from "../settings-page.js";
import { CycleSettingsForm } from "./cycle-settings.js";

const query = graphql(`
  query WorkspaceCycleSettings {
    currentWorkspace {
      id
      nextCycle {
        startDate
      }
      settings {
        cyclesEnabled
        cycleDuration
        cycleStartDay
        cycleCooldownTime
        upcomingCycleCount
        cycleIssueAutoAssignStarted
        cycleIssueAutoAssignCompleted
        cycleLockToActive
      }
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/settings/cycles/",
)({
  beforeLoad: ({ context, params }) => {
    if (!context.ability.can("read", "Cycle"))
      throw redirect({
        to: "/workspaces/$workspaceSlug/settings",
        params,
        replace: true,
      });
    return { title: t("cycle:settings.title") };
  },
  component: CycleSettingsPage,
});

function CycleSettingsPage() {
  const { t } = useTranslation("cycle");
  const workspace = useSelectedWorkspaceContext();
  const writable = useAbility().can("write", "Cycle");
  const { data, error, refetch } = useQuery(query, {
    context: workspaceRequest(workspace.slug),
    fetchPolicy: "no-cache",
  });
  return (
    <SettingsPage
      title={t("settings.title")}
      description={t("settings.schedule_hint")}
    >
      {error ? (
        <PageLayoutSection>
          <QueryReadError retry={refetch} />
        </PageLayoutSection>
      ) : data?.currentWorkspace?.id === workspace.id ? (
        <CycleSettingsForm
          key={
            workspace.id + String(data.currentWorkspace.settings.cyclesEnabled)
          }
          settings={data.currentWorkspace.settings}
          nextStart={data.currentWorkspace.nextCycle?.startDate}
          writable={writable}
          onSaved={async () => {
            await refetch();
          }}
        />
      ) : (
        <PageLayoutSection>
          <QueryLoading />
        </PageLayoutSection>
      )}
    </SettingsPage>
  );
}
