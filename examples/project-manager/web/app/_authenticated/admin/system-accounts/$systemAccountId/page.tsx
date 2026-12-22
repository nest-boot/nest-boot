import { useMutation } from "@apollo/client/react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation";
import { SystemAccountFormPage } from "@/components/system-account-form-page";
import {
  SYSTEM_ACCOUNT_DELETE,
  SYSTEM_ACCOUNT_UPDATE,
} from "@/graphql/system-accounts";
import { getPermissionOptions } from "@/lib/permissions";
import { createAbilitySubject } from "@/lib/ability";
import { useAbility } from "@/contexts/ability-context";
import { systemAccountSearchSchema } from "@/schemas/system-account-search-schema";
import { useResourceNavigation } from "@/hooks/use-resource-navigation";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context";

export const Route = createFileRoute(
  "/_authenticated/admin/system-accounts/$systemAccountId/",
)({ component: Details });
function Details() {
  const { account, accountPermissionOptions } = Route.useRouteContext();
  const ability = useAbility();
  const router = useRouter();
  const navigate = Route.useNavigate();
  const user = useAuthUserContext();
  const { backSearch } = useResourceNavigation({
    key: [user.id, "admin", "system-accounts"],
    searchSchema: systemAccountSearchSchema,
  });
  const [systemAccountUpdate] = useMutation(SYSTEM_ACCOUNT_UPDATE);
  const [systemAccountDelete] = useMutation(SYSTEM_ACCOUNT_DELETE);
  return (
    <SystemAccountFormPage
      key={account.id}
      account={account}
      canWrite={ability.can(
        "write",
        createAbilitySubject("SystemAccount", account),
      )}
      canEditName={ability.can(
        "write",
        createAbilitySubject("SystemAccount", account),
        "name",
      )}
      canEditPermissions={ability.can(
        "write",
        createAbilitySubject("SystemAccount", account),
        "permissions",
      )}
      canToggle={ability.can(
        "write",
        createAbilitySubject("SystemAccount", account),
        "enabled",
      )}
      canReadKeys={ability.can("read", "SystemApiKey")}
      options={getPermissionOptions(accountPermissionOptions)}
      onSave={async (_values, changes) => {
        await systemAccountUpdate({
          variables: {
            id: account.id,
            input: changes,
          },
        });
        await refreshAfterMutation(() => router.invalidate());
      }}
      onToggle={async () => {
        await systemAccountUpdate({
          variables: { id: account.id, input: { enabled: !account.enabled } },
        });
        await refreshAfterMutation(() => router.invalidate());
      }}
      onDelete={async () => {
        await systemAccountDelete({ variables: { id: account.id } });
        await navigate({ to: "/admin/system-accounts", search: backSearch });
      }}
    />
  );
}
