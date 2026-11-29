import { useLazyQuery, useMutation } from "@apollo/client/react";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { t } from "i18next";
import { useCallback } from "react";
import { z } from "zod";

import { REVOKE_USER_API_KEY } from "@/graphql/mutations/revoke-user-api-key";
import { graphql } from "@/gql";
import { UPDATE_USER_API_KEY } from "@/graphql/mutations/update-user-api-key";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context";
import { useCreatedApiKey } from "@/app/_authenticated/contexts/created-api-key-context";
import { ApiKeyFormPage } from "@/components/api-key-form-page";
import { Link } from "@/components/link";
import { useAbility } from "@/contexts/ability-context";
import { useResourceNavigation } from "@/hooks/use-resource-navigation";
import { createAbilitySubject } from "@/lib/ability";
import { createConnectionCursor } from "@/lib/graphql-connection";
import { apiKeySearchSchema } from "@/schemas/api-key-search-schema";
import { userApiKeysResourceKey } from "@/lib/resource-keys";
import { authPermissionValues, getPermissionOptions } from "@/lib/permissions";
import { isAccessDenied } from "@/lib/auth-errors";
import type { ResourceNavigationQueryOptions } from "@/hooks/use-resource-navigation";

const DELETE_USER_API_KEY = graphql(`
  mutation deleteUserApiKey($id: ID!) {
    deleteUserApiKey(id: $id) {
      id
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
`);

const GET_USER_API_KEY = graphql(`
  query getUserApiKeyDetails($id: ID!) {
    userApiKeyPermissions {
      permission
      grantable
      default
    }
    currentUser {
      apiKey(id: $id) {
        id
        name
        start
        prefix
        revokedAt
        permissions
        createdAt
        updatedAt
        lastUsedAt
        expiresAt
      }
    }
  }
`);

const GET_USER_API_KEY_NEIGHBORS = graphql(`
  query getUserApiKeyNeighbors(
    $cursor: String!
    $filter: UserApiKeyFilter
    $orderBy: UserApiKeyOrder
    $query: String
  ) {
    currentUser {
      id
      previous: apiKeys(
        last: 1
        before: $cursor
        filter: $filter
        orderBy: $orderBy
        query: $query
      ) {
        edges {
          cursor
          node {
            id
          }
        }
      }
      next: apiKeys(
        first: 1
        after: $cursor
        filter: $filter
        orderBy: $orderBy
        query: $query
      ) {
        edges {
          cursor
          node {
            id
          }
        }
      }
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/user/api-keys/$apiKeyId/",
)({
  component: ApiKeyDetailsPage,
  beforeLoad: async ({ context, params }) => {
    const denied = () => redirect({ to: "/user/api-keys" });
    if (!z.uuid().safeParse(params.apiKeyId).success) throw denied();
    const { data } = await context.apolloClient
      .query({
        query: GET_USER_API_KEY,
        variables: { id: params.apiKeyId },
        fetchPolicy: "network-only",
      })
      .catch((error: unknown) => {
        if (isAccessDenied(error)) throw denied();
        throw error;
      });
    const apiKey = data?.currentUser?.apiKey;
    if (
      !apiKey ||
      !context.ability.can("read", createAbilitySubject("UserApiKey", apiKey))
    )
      throw denied();
    return {
      apiKey,
      permissionOptions: data.userApiKeyPermissions,
      title: t("api-key:edit.title"),
    };
  },
});

function ApiKeyDetailsPage() {
  const { secret } = useCreatedApiKey();
  const { apiKey, permissionOptions } = Route.useRouteContext();
  const ability = useAbility();
  const router = useRouter();
  const navigate = Route.useNavigate();
  const [deleteApiKey] = useMutation(DELETE_USER_API_KEY);
  const [revoke] = useMutation(REVOKE_USER_API_KEY);
  const [updateApiKey] = useMutation(UPDATE_USER_API_KEY);
  const [loadNeighbors] = useLazyQuery(GET_USER_API_KEY_NEIGHBORS, {
    fetchPolicy: "network-only",
  });
  const currentUser = useAuthUserContext();
  const query = useCallback(
    async ({
      search,
    }: ResourceNavigationQueryOptions<typeof apiKeySearchSchema>) => {
      const { query, filter, orderBy } = search;
      const cursor = createConnectionCursor(apiKey, search);
      const { data } = await loadNeighbors({
        variables: {
          query,
          filter,
          orderBy,
          cursor,
        },
      });
      if (!data?.currentUser) return undefined;
      return {
        previousEdge: data.currentUser?.previous.edges[0],
        nextEdge: data.currentUser?.next.edges[0],
      };
    },
    [apiKey, loadNeighbors],
  );
  const navigation = useResourceNavigation({
    key: [currentUser.id, ...userApiKeysResourceKey],
    searchSchema: apiKeySearchSchema,
    // Keep the saved return position while revealing a newly created key.
    query: secret ? undefined : query,
  });
  const { previousEdge, nextEdge, backSearch } = navigation;
  return (
    <ApiKeyFormPage
      key={apiKey.id}
      apiKey={apiKey}
      canWrite={ability.can(
        "write",
        createAbilitySubject("UserApiKey", apiKey),
      )}
      canEditName={ability.can(
        "write",
        createAbilitySubject("UserApiKey", apiKey),
        "name",
      )}
      canEditPermissions={ability.can(
        "write",
        createAbilitySubject("UserApiKey", apiKey),
        "permissions",
      )}
      listPath={"/user/api-keys"}
      listSearch={backSearch}
      paginationActions={{
        previous: {
          disabled: !previousEdge,
          render: previousEdge ? (
            <Link to={"/user/api-keys/" + previousEdge.node.id} />
          ) : undefined,
        },
        next: {
          disabled: !nextEdge,
          render: nextEdge ? (
            <Link to={"/user/api-keys/" + nextEdge.node.id} />
          ) : undefined,
        },
      }}
      permissionValues={authPermissionValues}
      permissionOptions={getPermissionOptions(permissionOptions)}
      canRevoke={ability.can(
        "write",
        createAbilitySubject("UserApiKey", apiKey),
        "revokedAt",
      )}
      onRevoke={async () => {
        await revoke({ variables: { id: apiKey.id } });
        await router.invalidate();
      }}
      onDelete={async () => {
        await deleteApiKey({ variables: { id: apiKey.id } });
        await navigate({ to: "/user/api-keys", search: backSearch });
      }}
      onSave={async (_values, changes) => {
        await updateApiKey({
          variables: {
            id: apiKey.id,
            input: changes,
          },
        });
        await router.invalidate();
        return undefined;
      }}
    />
  );
}
