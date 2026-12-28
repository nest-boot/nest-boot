import { createFileRoute, redirect } from "@tanstack/react-router";
import { t } from "i18next";
import { useTranslation } from "react-i18next";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context";
import { Link } from "@/components/link";
import { WorkspaceServiceAccountForm } from "@/components/workspace-service-account-form";
import { Page } from "@/components/thread-ui/page";
import { WorkspaceMemberType } from "@/gql/graphql";
import { graphql } from "@/gql";
import { useResourceNavigation } from "@/hooks/use-resource-navigation";
import { createAbilitySubject } from "@/lib/ability";
import { getWorkspaceMembersResourceKey } from "@/lib/resource-keys";
import { workspaceMemberSearchSchema } from "@/schemas/workspace-member-search-schema";
import { isAccessDenied } from "@/lib/auth-errors";

const GET_WORKSPACE_SERVICE_ACCOUNT_GRANTS = graphql(`
  query getWorkspaceServiceAccountGrantsFromCreateWorkspaceMemberRoute {
    workspaceRoles {
      role
      grantable
    }
    workspacePermissions {
      permission
      grantable
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/settings/members/create-service-account/",
)({
  component: CreateWorkspaceServiceAccountPage,
  beforeLoad: async ({ context, params }) => {
    if (!context.ability.can("read", "WorkspaceMember")) {
      throw redirect({ to: "/workspaces/$workspaceSlug", params });
    }
    if (
      !context.ability.can(
        "write",
        createAbilitySubject("WorkspaceMember", {
          workspaceId: context.selectedWorkspace.id,
          type: WorkspaceMemberType.SERVICE_ACCOUNT,
        }),
      )
    ) {
      throw redirect({
        to: "/workspaces/$workspaceSlug/settings/members",
        params,
      });
    }
    const { data } = await context.apolloClient
      .query({
        query: GET_WORKSPACE_SERVICE_ACCOUNT_GRANTS,
        fetchPolicy: "network-only",
        context: { headers: { "x-workspace": params.workspaceSlug } },
      })
      .catch((error: unknown) => {
        if (isAccessDenied(error))
          throw redirect({
            to: "/workspaces/$workspaceSlug/settings/members",
            params,
          });
        throw error;
      });
    return {
      title: t("workspace-member:service_account.create"),
      roleOptions: data?.workspaceRoles ?? [],
      permissionOptions: data?.workspacePermissions ?? [],
    };
  },
});

function CreateWorkspaceServiceAccountPage() {
  const { t } = useTranslation();
  const { workspaceSlug } = Route.useParams();
  const {
    selectedWorkspace: { id: workspaceId },
  } = Route.useRouteContext();
  const { roleOptions, permissionOptions } = Route.useRouteContext();
  const currentUser = useAuthUserContext();
  const { backSearch } = useResourceNavigation({
    key: [currentUser.id, ...getWorkspaceMembersResourceKey(workspaceId)],
    searchSchema: workspaceMemberSearchSchema,
  });

  return (
    <Page
      variant="compact"
      title={t("workspace-member:service_account.create")}
      breadcrumbActions={[
        {
          label: t("workspace-member:title"),
          render: (
            <Link
              to="/workspaces/$workspaceSlug/settings/members"
              params={{ workspaceSlug }}
              search={backSearch}
            />
          ),
        },
      ]}
    >
      <WorkspaceServiceAccountForm
        key={workspaceId}
        workspaceSlug={workspaceSlug}
        roleOptions={roleOptions}
        permissionOptions={permissionOptions}
      />
    </Page>
  );
}
