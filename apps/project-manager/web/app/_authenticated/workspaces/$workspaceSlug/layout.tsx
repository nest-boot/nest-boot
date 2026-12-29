import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { Bot } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import { graphql } from "@/gql";
import { Layout, LayoutContent } from "@/components/thread-ui/layout";
import { createAbility, createAbilitySubject } from "@/lib/ability";
import { AbilityProvider } from "@/contexts/ability-context";
import { isAccessDenied } from "@/lib/auth-errors";
import { createUrlIdentifierSchema } from "@/lib/url-identifier";
import { WorkspaceSidebar } from "./components/workspace-sidebar";
import { AuthWorkspaceMemberProvider } from "./contexts/auth-workspace-member-context";
import { SelectedWorkspaceProvider } from "./contexts/selected-workspace-context";

const GET_CURRENT_WORKSPACE_FROM_WORKSPACE_LAYOUT = graphql(`
  query getCurrentWorkspaceFromWorkspaceLayout($workspaceSlug: String!) {
    workspace(slug: $workspaceSlug) {
      id
      name
      slug
      language
      timezone
      createdAt
      updatedAt
      workflowSettings {
        cyclesEnabled
        triageEnabled
        triageRequirePriority
      }
    }
    currentWorkspaceMember {
      workspaceId
      id
      roles
      permissions
      type
      status
      name
      email
    }
    currentAbilityRules {
      actions
      subjects
      fields
      conditions
      inverted
      reason
    }
  }
`);

const workspaceSlugSchema = createUrlIdentifierSchema("Invalid workspace slug");

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug",
)({
  component: WorkspaceLayout,
  beforeLoad: async ({ context: { apolloClient, i18n }, params }) => {
    const { workspaceSlug } = params;
    const slug = workspaceSlugSchema.safeParse(workspaceSlug);
    if (!slug.success || slug.data !== workspaceSlug) {
      throw redirect({ to: "/workspaces" });
    }
    const [{ data, error }] = await Promise.all([
      apolloClient.query({
        query: GET_CURRENT_WORKSPACE_FROM_WORKSPACE_LAYOUT,
        variables: {
          workspaceSlug,
        },
        context: { headers: { "x-workspace": workspaceSlug } },
        errorPolicy: "all",
        fetchPolicy: "network-only",
      }),
      i18n.loadNamespaces([
        "agent",
        "comment",
        "custom-field",
        "cycle",
        "file",
        "issue",
        "label",
        "project",
      ]),
    ]);

    if (error && !isAccessDenied(error)) throw error;
    if (error || !data?.workspace || !data.currentWorkspaceMember) {
      throw redirect({ to: "/workspaces" });
    }

    const ability = createAbility(data.currentAbilityRules);
    if (
      !ability.can("read", createAbilitySubject("Workspace", data.workspace))
    ) {
      throw redirect({ to: "/workspaces" });
    }

    return {
      currentWorkspaceMember: data.currentWorkspaceMember,
      selectedWorkspace: data.workspace,
      ability,
    };
  },
});

function WorkspaceLayout() {
  const { t } = useTranslation("agent");
  const { selectedWorkspace, currentWorkspaceMember, ability } =
    Route.useRouteContext();
  return (
    <SelectedWorkspaceProvider value={selectedWorkspace}>
      <AuthWorkspaceMemberProvider value={currentWorkspaceMember}>
        <AbilityProvider ability={ability}>
          <Layout>
            <WorkspaceSidebar workspace={selectedWorkspace} />

            <LayoutContent
              toolbarAction={
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  disabled
                  aria-label={t("title")}
                >
                  <Bot aria-hidden className="size-5" />
                </Button>
              }
            >
              <Outlet key={selectedWorkspace.id} />
            </LayoutContent>
          </Layout>
        </AbilityProvider>
      </AuthWorkspaceMemberProvider>
    </SelectedWorkspaceProvider>
  );
}
