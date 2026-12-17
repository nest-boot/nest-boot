import { useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AuthPageShell } from "@/app/auth/components/auth-page-shell";
import { LoginForm } from "@/app/auth/components/login-form";
import { QueryLoading } from "@/components/query-feedback";
import { Button } from "@/components/thread-ui/button";
import { CheckboxGroup } from "@/components/thread-ui/checkbox-group";
import { Select } from "@/components/thread-ui/select";
import { graphql } from "@/gql";
import { OAuthScope } from "@/gql/graphql";

const workspaces = graphql(`
  query oauthConsentWorkspaces($after: String) {
    oauthScopes {
      scope
      value
    }
    currentUser {
      workspaces(first: 50, after: $after) {
        edges {
          node {
            id
            name
            slug
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`);

export const Route = createFileRoute("/_authenticated/oauth/consent/")({
  validateSearch: (search) => ({
    oauth_query:
      typeof search.oauth_query === "string" ? search.oauth_query : "",
  }),
  component: ConsentPage,
});

function ConsentPage() {
  const { t, i18n } = useTranslation();
  const { currentUser, currentSession } = Route.useRouteContext();
  const { oauth_query } = Route.useSearch();
  const query = new URLSearchParams(oauth_query);
  const requested = query.get("scope")?.split(" ") ?? [];
  const labels: Record<OAuthScope, string> = {
    [OAuthScope.PROJECT_MANAGEMENT__READ]: t("auth:oauthProvider.read"),
    [OAuthScope.PROJECT_MANAGEMENT__WRITE]: t("auth:oauthProvider.write"),
    [OAuthScope.OFFLINE_ACCESS]: t("auth:oauthProvider.offline"),
  };
  const [workspace, setWorkspace] = useState("");
  const [selected, setSelected] = useState<Array<OAuthScope>>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const { data, loading, error, fetchMore } = useQuery(workspaces);
  const connection = data?.currentUser?.workspaces;
  const permissions = (data?.oauthScopes ?? []).filter(
    ({ scope, value }) => labels[scope] && requested.includes(value),
  );
  const allowed = permissions.filter(
    ({ scope }) => !selected || selected.includes(scope),
  );

  async function submit(accept: boolean) {
    setPending(true);
    setFailed(false);
    try {
      const response = await fetch("/api/auth/oauth2/consent", {
        method: "POST",
        headers: {
          "accept-language": i18n.resolvedLanguage ?? i18n.language,
          "content-type": "application/json",
          "x-workspace": workspace,
        },
        referrerPolicy: "no-referrer",
        body: JSON.stringify({
          oauth_query,
          accept,
          ...(accept && { scope: allowed.map(({ value }) => value).join(" ") }),
        }),
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      const url = new URL(result.url);
      const callback = new URL(query.get("redirect_uri") ?? "");
      if (
        url.origin !== callback.origin ||
        url.pathname !== callback.pathname ||
        !(
          url.protocol === "https:" ||
          (url.protocol === "http:" &&
            ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
        )
      ) {
        throw new Error();
      }
      window.location.assign(url.href);
    } catch {
      setFailed(true);
      setPending(false);
    }
  }

  if (loading && !data) return <QueryLoading />;

  if (window.top !== window.self || !query.has("sig") || !permissions.length) {
    return (
      <p role="alert" className="p-6">
        {t("auth:oauthProvider.invalid")}
      </p>
    );
  }

  // Better Auth signs the request timestamp in milliseconds and verifies
  // session freshness again when accepting consent.
  const forceLogin = query.get("prompt")?.split(" ").includes("login");
  const issuedAt = Number(query.get("ba_iat"));
  if (
    forceLogin &&
    currentSession &&
    Date.parse(currentSession.createdAt) < issuedAt
  ) {
    return (
      <AuthPageShell>
        <LoginForm mode="login" redirect={`/oauth/consent?${oauth_query}`} />
      </AuthPageShell>
    );
  }

  return (
    <main className="bg-muted/40 grid h-full items-center overflow-auto p-4">
      <section className="bg-background mx-auto w-full max-w-md space-y-5 rounded-xl border p-6 shadow-sm">
        <h1 className="text-xl font-semibold">
          {t("auth:oauthProvider.title")}
        </h1>
        <p className="text-muted-foreground text-sm">{currentUser.email}</p>
        <dl className="bg-muted space-y-1 rounded-md p-3 text-sm">
          <dt>{t("auth:oauthProvider.client")}</dt>
          <dd className="font-mono break-all">{query.get("client_id")}</dd>
          <dt className="pt-2">{t("auth:oauthProvider.callback")}</dt>
          <dd className="font-mono break-all">{query.get("redirect_uri")}</dd>
        </dl>
        <Select<string>
          label={t("auth:oauthProvider.workspace")}
          placeholder={t("auth:oauthProvider.choose")}
          disabled={pending}
          value={workspace || null}
          onValueChange={(value) => setWorkspace(value ?? "")}
          items={
            connection?.edges.map(({ node }) => ({
              label: node.name + " (" + node.slug + ")",
              value: node.id,
            })) ?? []
          }
        />
        {connection?.pageInfo.hasNextPage && (
          <Button
            variant="outline"
            loading={loading}
            onClick={() =>
              fetchMore({
                variables: { after: connection.pageInfo.endCursor },
                updateQuery(previous, { fetchMoreResult }) {
                  const next = fetchMoreResult.currentUser?.workspaces;
                  if (!next || !previous.currentUser?.workspaces)
                    return previous;
                  return {
                    ...previous,
                    currentUser: {
                      ...previous.currentUser,
                      workspaces: {
                        ...next,
                        edges: [
                          ...previous.currentUser.workspaces.edges,
                          ...next.edges,
                        ],
                      },
                    },
                  };
                },
              })
            }
          >
            {t("auth:oauthProvider.more")}
          </Button>
        )}
        <CheckboxGroup
          disabled={pending}
          value={allowed.map(({ scope }) => scope)}
          onValueChange={setSelected}
          items={permissions.map(({ scope }) => ({
            value: scope,
            label: labels[scope],
          }))}
        />
        <p className="text-muted-foreground text-sm">
          {t("auth:oauthProvider.includedAccess")}
        </p>
        {(failed || error) && (
          <p role="alert" className="text-destructive text-sm">
            {t("auth:oauthProvider.invalid")}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => submit(false)}
          >
            {t("auth:oauthProvider.deny")}
          </Button>
          <Button
            disabled={
              pending ||
              !workspace ||
              !allowed.some(({ scope }) => scope !== OAuthScope.OFFLINE_ACCESS)
            }
            onClick={() => submit(true)}
          >
            {t("auth:oauthProvider.allow")}
          </Button>
        </div>
      </section>
    </main>
  );
}
