import { useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { graphql } from "@/gql";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context";
import { useAbility } from "@/contexts/ability-context";
import { useResourceNavigation } from "@/hooks/use-resource-navigation";

import { ApiKeysPage } from "@/components/api-keys-page";
import { apiKeySearchSchema } from "@/schemas/api-key-search-schema";
import { createAbilitySubject } from "@/lib/ability";
import { getWorkspaceApiKeysResourceKey } from "@/lib/resource-keys";
import { useSettingsBreadcrumbActions } from "../settings-page.js";

const GET_WORKSPACE_API_KEYS = graphql(`
  query getWorkspaceApiKeys(
    $after: String
    $before: String
    $first: Int
    $last: Int
    $filter: WorkspaceApiKeyFilter
    $orderBy: WorkspaceApiKeyOrder
    $query: String
  ) {
    workspaceApiKeys(
      after: $after
      before: $before
      first: $first
      last: $last
      orderBy: $orderBy
      filter: $filter
      query: $query
    ) {
      edges {
        node {
          id
          member {
            __typename

            id
            name
            type
            workspaceId
          }
          name
          start
          prefix
          revokedAt
          permissions
          createdAt
          lastUsedAt
          expiresAt
        }
      }
      pageInfo {
        endCursor
        hasNextPage
        hasPreviousPage
        startCursor
      }
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/settings/api-keys/",
)({
  component: ScopedApiKeysComponent,
  validateSearch: apiKeySearchSchema,
});

function ScopedApiKeysComponent() {
  const { workspaceSlug } = Route.useParams();
  return <ApiKeysComponent key={workspaceSlug} />;
}

function ApiKeysComponent() {
  const { workspaceSlug } = Route.useParams();
  const {
    selectedWorkspace: { id: workspaceId },
  } = Route.useRouteContext();
  const { t } = useTranslation();
  const ability = useAbility();
  const search = Route.useSearch();
  const breadcrumbActions = useSettingsBreadcrumbActions();
  const currentUser = useAuthUserContext();
  useResourceNavigation({
    key: [currentUser.id, ...getWorkspaceApiKeysResourceKey(workspaceId)],
    searchSchema: apiKeySearchSchema,
    search,
  });
  const listQuery = useQuery(GET_WORKSPACE_API_KEYS, {
    fetchPolicy: "no-cache",
    context: {
      headers: { "x-workspace": workspaceSlug },
      queryDeduplication: false,
    },
    variables: search,
  });
  const connection = listQuery.data?.workspaceApiKeys;

  return (
    <ApiKeysPage
      queryState={listQuery}
      showOwner
      ownerPath={(owner) =>
        owner.__typename === "WorkspaceMember" &&
        ability.can(
          "read",
          createAbilitySubject("WorkspaceMember", { ...owner, workspaceId }),
        )
          ? `/workspaces/${workspaceSlug}/settings/members/${owner.id}`
          : undefined
      }
      subject="WorkspaceApiKey"
      ability={ability}
      breadcrumbActions={breadcrumbActions}
      title={t("api-key:title")}
      description={t("api-key:description")}
      createPath={`/workspaces/${workspaceSlug}/settings/api-keys/create`}
      detailPath={(id) =>
        `/workspaces/${workspaceSlug}/settings/api-keys/${id}`
      }
      search={search}
      apiKeys={
        connection?.edges.map((edge) => ({
          ...edge.node,
          workspaceId,
          owner:
            edge.node.member?.__typename === "WorkspaceMember"
              ? edge.node.member
              : null,
        })) ?? []
      }
      pageInfo={connection?.pageInfo}
    />
  );
}
