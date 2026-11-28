import { createFileRoute } from "@tanstack/react-router";
import { t } from "i18next";
import { useTranslation } from "react-i18next";
import { KeyRound, UsersRound } from "lucide-react";
import { Link } from "@/components/link";
import { OverviewCard } from "@/components/overview-card";
import { Button } from "@/components/thread-ui/button";
import { Page } from "@/components/thread-ui/page";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { useAbility } from "@/contexts/ability-context";
import { useSelectedWorkspaceContext } from "./contexts/selected-workspace-context";

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/",
)({
  component: Overview,
  beforeLoad: () => ({ title: t("common:overview.title") }),
});
function Overview() {
  const { t } = useTranslation();
  const ability = useAbility();
  const workspace = useSelectedWorkspaceContext();
  const canReadWorkspaceMembers = ability.can("read", "WorkspaceMember");
  const canReadApiKeys = ability.can("read", "WorkspaceApiKey");
  return (
    <Page
      title={t("common:overview.title")}
      description={t("workspace:overview.description", {
        name: workspace.name,
      })}
    >
      <PageLayout>
        <PageLayoutSection>
          <div className="grid gap-4 @3xl/page-layout:grid-cols-2">
            {canReadWorkspaceMembers && (
              <OverviewCard
                title={t("sidebar:navigation.members")}
                description={t("workspace:overview.members")}
                icon={<UsersRound />}
                action={
                  <Button
                    variant="outline"
                    render={
                      <Link
                        to="/workspaces/$workspaceSlug/members"
                        params={{ workspaceSlug: workspace.slug }}
                      />
                    }
                  >
                    {t("workspace:overview.manage_members")}
                  </Button>
                }
              />
            )}
            {canReadApiKeys && (
              <OverviewCard
                title={t("sidebar:navigation.api_keys")}
                description={t("workspace:overview.api_keys")}
                icon={<KeyRound />}
                action={
                  <Button
                    variant="outline"
                    render={
                      <Link
                        to="/workspaces/$workspaceSlug/api-keys"
                        params={{ workspaceSlug: workspace.slug }}
                      />
                    }
                  >
                    {t("common:overview.view_api_keys")}
                  </Button>
                }
              />
            )}
          </div>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
