import { z } from "zod";
import { useMutation } from "@apollo/client/react";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { t } from "i18next";
import { adminApiKeysResourceKey } from "@/lib/resource-keys";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation";
import { SystemApiKeyPermission } from "@/gql/graphql";
import { ApiKeyFormPage } from "@/components/api-key-form-page";
import {
  SYSTEM_API_KEY_DETAILS,
  SYSTEM_API_KEY_PERMISSIONS,
  SYSTEM_API_KEY_REVOKE,
  SYSTEM_API_KEY_UPDATE,
} from "@/graphql/system-accounts";
import { getPermissionOptions } from "@/lib/permissions";
import { useAbility } from "@/contexts/ability-context";
import { createAbilitySubject } from "@/lib/ability";
import { isAccessDenied } from "@/lib/auth-errors";
import { useResourceNavigation } from "@/hooks/use-resource-navigation";
import { apiKeySearchSchema } from "@/schemas/api-key-search-schema";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context";

export const Route = createFileRoute(
  "/_authenticated/admin/api-keys/$apiKeyId/",
)({
  component: Details,
  beforeLoad: async ({ context, params }) => {
    const denied = () => redirect({ to: "/admin/api-keys" });
    if (!z.uuid().safeParse(params.apiKeyId).success) throw denied();
    const { data } = await context.apolloClient
      .query({
        query: SYSTEM_API_KEY_DETAILS,
        variables: { id: params.apiKeyId },
        fetchPolicy: "network-only",
      })
      .catch((error: unknown) => {
        if (isAccessDenied(error)) throw denied();
        throw error;
      });
    const apiKey = data?.systemApiKey;
    if (
      !apiKey ||
      !context.ability.can("read", createAbilitySubject("SystemApiKey", apiKey))
    )
      throw denied();
    const choices = await context.apolloClient.query({
      query: SYSTEM_API_KEY_PERMISSIONS,
      variables: { apiKeyId: apiKey.id },
      fetchPolicy: "network-only",
    });
    return {
      apiKey,
      permissionOptions:
        choices?.data?.systemApiKeyPermissions ?? context.keyPermissionOptions,
      title: t("api-key:edit.title"),
    };
  },
});
function Details() {
  const { apiKey, permissionOptions } = Route.useRouteContext();
  const ability = useAbility();
  const router = useRouter();
  const user = useAuthUserContext();
  const { backSearch } = useResourceNavigation({
    key: [user.id, ...adminApiKeysResourceKey],
    searchSchema: apiKeySearchSchema,
  });
  const [systemApiKeyUpdate] = useMutation(SYSTEM_API_KEY_UPDATE);
  const [systemApiKeyRevoke] = useMutation(SYSTEM_API_KEY_REVOKE);
  return (
    <ApiKeyFormPage
      ownerName={
        apiKey.systemAccount?.__typename === "SystemAccount"
          ? apiKey.systemAccount.name
          : undefined
      }
      key={apiKey.id}
      apiKey={apiKey}
      canWrite={ability.can(
        "write",
        createAbilitySubject("SystemApiKey", apiKey),
      )}
      canEditName={ability.can(
        "write",
        createAbilitySubject("SystemApiKey", apiKey),
        "name",
      )}
      canEditPermissions={ability.can(
        "write",
        createAbilitySubject("SystemApiKey", apiKey),
        "permissions",
      )}
      listPath="/admin/api-keys"
      listSearch={backSearch}
      permissionValues={Object.values(SystemApiKeyPermission)}
      permissionOptions={getPermissionOptions(permissionOptions)}
      permissionsHint={t("admin:system_accounts.key_permissions_hint")}
      onSave={async (_values, changes) => {
        await systemApiKeyUpdate({
          variables: {
            id: apiKey.id,
            input: changes,
          },
        });
        await refreshAfterMutation(() => router.invalidate());
      }}
      canRevoke={ability.can(
        "write",
        createAbilitySubject("SystemApiKey", apiKey),
        "revokedAt",
      )}
      onRevoke={async () => {
        await systemApiKeyRevoke({ variables: { id: apiKey.id } });
        await refreshAfterMutation(() => router.invalidate());
      }}
    />
  );
}
