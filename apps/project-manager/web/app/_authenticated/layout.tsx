import { useMutation } from "@apollo/client/react";
import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { graphql } from "@/gql";
import { createAbility } from "@/lib/ability";
import { AbilityProvider } from "@/contexts/ability-context";
import { isAccessDenied } from "@/lib/auth-errors";
import { CreatedApiKeyProvider } from "./contexts/created-api-key-context";
import { AuthUserProvider } from "./contexts/auth-user-context";

const GET_CURRENT_USER_FROM_AUTHENTICATED_ROUTE = graphql(`
  query getCurrentUserFromAuthenticatedRoute {
    currentUser {
      id
      name
      email
      language
      timezone
      updatedAt
      permissions
    }
    currentSession {
      createdAt
      impersonatedById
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

const USER_IMPERSONATION_STOP_FROM_AUTHENTICATED_ROUTE = graphql(`
  mutation userImpersonationStopFromAuthenticatedRoute {
    userImpersonationStop {
      id
    }
  }
`);

export const Route = createFileRoute("/_authenticated")({
  component: AuthenticatedLayout,
  beforeLoad: async ({ context: { apolloClient, i18n } }) => {
    try {
      const { data } = await apolloClient.query({
        query: GET_CURRENT_USER_FROM_AUTHENTICATED_ROUTE,
        fetchPolicy: "network-only",
      });

      if (!data?.currentUser) {
        throw redirect({
          to: "/auth/login",
          search: { redirect: location.href },
        });
      }
      await i18n.loadNamespaces([
        "admin",
        "auth",
        "api-key",
        "permission",
        "sidebar",
        "thread-ui",
        "user",
        "workspace",
        "workspace-member",
      ]);

      return {
        currentUser: data.currentUser,
        currentSession: data.currentSession,
        ability: createAbility(data.currentAbilityRules),
      };
    } catch (error) {
      if (!isAccessDenied(error)) throw error;
      throw redirect({
        to: "/auth/login",
        search: { redirect: location.href },
      });
    }
  },
});

function AuthenticatedLayout() {
  const { currentUser, ability } = Route.useRouteContext();
  return (
    <AuthUserProvider value={currentUser}>
      <AbilityProvider ability={ability}>
        <CreatedApiKeyProvider key={currentUser.id}>
          <AuthenticatedContent />
        </CreatedApiKeyProvider>
      </AbilityProvider>
    </AuthUserProvider>
  );
}

function AuthenticatedContent() {
  const { t } = useTranslation();
  const { currentSession } = Route.useRouteContext();
  const [userImpersonationStop, { loading }] = useMutation(
    USER_IMPERSONATION_STOP_FROM_AUTHENTICATED_ROUTE,
  );

  return (
    <div className="flex h-svh flex-col">
      {currentSession?.impersonatedById ? (
        <div className="bg-secondary text-secondary-foreground z-50 flex min-h-12 shrink-0 items-center justify-center gap-4 px-4 py-2 text-sm shadow">
          <span>{t("admin:impersonation.active")}</span>
          <Button
            size="sm"
            variant="outline"
            loading={loading}
            onClick={async () => {
              try {
                await userImpersonationStop();
                window.location.assign("/admin/users");
              } catch {
                // A rejected restore may already have revoked the session.
                window.location.reload();
              }
            }}
          >
            {t("admin:impersonation.stop")}
          </Button>
        </div>
      ) : null}
      <div className="relative min-h-0 flex-1 [&_[data-slot=sidebar-container]]:absolute [&_[data-slot=sidebar-container]]:h-full [&>[data-slot=layout]]:h-full">
        <Outlet />
      </div>
    </div>
  );
}
