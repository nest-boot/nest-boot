import { useId, useState } from "react";
import { useForm, useSelector } from "@tanstack/react-form";
import { useTranslation } from "react-i18next";
import { AlertTriangle } from "lucide-react";
import z from "zod";

import {
  defaultFormOptions,
  handleFieldBlur,
  resetFormAfterSave,
  submitForm,
} from "@/lib/form";
import { useCreatedApiKey } from "@/app/_authenticated/contexts/created-api-key-context";
import { Link } from "@/components/link";
import { PermissionCheckboxGroup } from "@/components/permission-checkbox-group";

import { Input } from "@/components/thread-ui/input";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { Page } from "@/components/thread-ui/page";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { toast } from "@/components/thread-ui/toast";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { getFormErrorMessage } from "@/lib/form-errors";
import { useFormChanges, useSyncFormChanges } from "@/hooks/use-form-changes";
import { SubmitButton } from "@/components/form/submit-button";
import { ApiKeyMetadata } from "./api-key-metadata";
import { ApiKeySecretField } from "./api-key-secret-field";
import {
  ApiKeyAccountField,
  ApiKeyMemberSelectionField,
} from "./api-key-owner-fields";
import type { PermissionOption } from "@/lib/permissions";
import type { ApiKeySearch } from "@/schemas/api-key-search-schema";
import type { ApiKeyRow } from "@/components/api-keys-page";
import type { PagePaginationActionsConfig } from "@/components/thread-ui/page";
import type {
  SystemApiKeyPermission,
  UserApiKeyPermission,
  WorkspaceApiKeyPermission,
} from "@/gql/graphql";
import type { ApiKeyAccountOption } from "./api-key-owner-fields";

type CredentialPermission =
  | UserApiKeyPermission
  | WorkspaceApiKeyPermission
  | SystemApiKeyPermission;

interface ApiKeyFormPageProps<Permission extends CredentialPermission> {
  apiKey?: Omit<ApiKeyRow<Permission>, "owner"> & { updatedAt: string };
  ownerName?: string;
  canWrite: boolean;
  canEditName?: boolean;
  canEditPermissions?: boolean;
  listPath: string;
  listSearch?: ApiKeySearch;
  paginationActions?: PagePaginationActionsConfig;
  permissionsHint?: string;
  permissionValues: ReadonlyArray<Permission>;
  permissionOptions: ReadonlyArray<PermissionOption<Permission>>;
  memberOptions?: Array<ApiKeyAccountOption>;
  systemAccountOptions?: Array<ApiKeyAccountOption>;
  canCreateSystemAccount?: boolean;
  onSystemAccountChange?: (id: string) => ReadonlyArray<Permission>;
  canCreateWorkspaceServiceAccount?: boolean;
  currentWorkspaceMemberId?: string;
  defaultPermissions?: ReadonlyArray<Permission>;
  canRevoke?: boolean;
  onRevoke?: () => Promise<void>;
  onSave: (
    input: {
      name: string;
      memberId?: string;
      systemAccountId?: string;
      permissions: Array<Permission>;
    },
    changes: Partial<{ name: string; permissions: Array<Permission> }>,
  ) => Promise<void>;
}

/** All owner scopes use the same editor; only creation can reveal the full secret. */
export function ApiKeyFormPage<Permission extends CredentialPermission>({
  apiKey,
  ownerName,
  canWrite,
  canEditName = canWrite,
  canEditPermissions = canWrite,
  listPath,
  listSearch,
  paginationActions,
  permissionValues,
  permissionsHint,
  permissionOptions,
  defaultPermissions = [],
  memberOptions,
  systemAccountOptions,
  canCreateSystemAccount = true,
  onSystemAccountChange,
  canCreateWorkspaceServiceAccount = true,
  currentWorkspaceMemberId,
  onSave,
  canRevoke = canWrite,
  onRevoke,
}: ApiKeyFormPageProps<Permission>) {
  const { t } = useTranslation();
  const isRevoked = Boolean(apiKey?.revokedAt);
  const canSave =
    canWrite && !isRevoked && (!apiKey || canEditName || canEditPermissions);
  const formId = useId();
  const { secret } = useCreatedApiKey();
  const createdKey = apiKey ? secret : undefined;
  const [pendingRevoke, setPendingRevoke] = useState(false);
  const [memberSelection, setMemberSelection] = useState<
    "you" | "serviceAccount"
  >("you");
  const systemOwner = systemAccountOptions !== undefined;
  const accountOptions = systemAccountOptions ?? memberOptions;
  const canCreateAccount = systemOwner
    ? canCreateSystemAccount
    : canCreateWorkspaceServiceAccount;
  const isPermission = (value: string): value is Permission =>
    permissionValues.some((permission) => permission === value);
  const initialPermissions: Array<CredentialPermission> =
    apiKey?.permissions ??
    defaultPermissions.filter((permission) =>
      permissionOptions.some(
        (option) => option.value === permission && option.grantable !== false,
      ),
    );
  const metadataChanges = useFormChanges(
    { name: apiKey?.name.trim() ?? "", permissions: initialPermissions },
    {
      revision: apiKey?.updatedAt,
      setFields: ["permissions"],
      normalize: (values) => ({ ...values, name: values.name.trim() }),
    },
  );
  const form = useForm({
    ...defaultFormOptions,
    defaultValues: {
      ...metadataChanges.defaultValues,
      memberId: "",
      systemAccountId: "",
    },
    validators: {
      onDynamic: z.object({
        name: z
          .string()
          .trim()
          .min(1, t("api-key:form.name.required"))
          .max(255, t("api-key:form.name.too_long")),
        memberId: z.string(),
        systemAccountId: z.string(),
        permissions: z.array(z.enum(permissionValues)),
      }),
    },

    onSubmit: async ({ value, formApi }) => {
      if (!canSave || pendingRevoke) return;
      if (
        memberOptions &&
        memberSelection === "serviceAccount" &&
        !value.memberId &&
        !canCreateWorkspaceServiceAccount
      ) {
        formApi.setErrorMap({
          onSubmit: { form: t("api-key:form.member.required"), fields: {} },
        });
        return;
      }
      if (systemOwner && !value.systemAccountId && !canCreateSystemAccount) {
        formApi.setErrorMap({
          onSubmit: {
            form: t("admin:system_accounts.select_required"),
            fields: {},
          },
        });
        return;
      }
      const normalized = metadataChanges.normalize(value);
      const memberId =
        memberSelection === "you" ? currentWorkspaceMemberId : value.memberId;
      const input = {
        name: normalized.name,
        ...(memberOptions && memberId ? { memberId } : {}),
        ...(systemOwner && value.systemAccountId
          ? { systemAccountId: value.systemAccountId }
          : {}),
        permissions: normalized.permissions.filter(isPermission),
      };
      const values = { name: input.name, permissions: input.permissions };
      const changed = metadataChanges.getChanges(values);
      const changes = {
        ...(changed.name !== undefined ? { name: changed.name } : {}),
        ...(changed.permissions !== undefined
          ? { permissions: changed.permissions.filter(isPermission) }
          : {}),
      };
      if (apiKey && !Object.keys(changes).length) return;
      try {
        await onSave(input, changes);
        if (apiKey) {
          metadataChanges.accept(values);
          resetFormAfterSave(formApi, value, {
            ...input,
            memberId: value.memberId,
            systemAccountId: value.systemAccountId,
          });
        }
        toast.add({
          type: "success",
          title: t(
            apiKey
              ? "api-key:toast.updated_success"
              : "api-key:toast.created_success",
          ),
        });
      } catch (error) {
        formApi.setErrorMap({
          onSubmit: {
            form:
              error instanceof Error
                ? error.message
                : t("api-key:form.save_failed"),
            fields: {},
          },
        });
      }
    },
  });
  const submitting = useSelector(form.store, (state) => state.isSubmitting);
  useSyncFormChanges(form, metadataChanges, Boolean(apiKey));
  const error = useSelector(form.store, (state) =>
    getFormErrorMessage(state.errors),
  );

  const handleRevoke = async () => {
    if (
      !apiKey ||
      isRevoked ||
      !canWrite ||
      !canRevoke ||
      !onRevoke ||
      submitting ||
      pendingRevoke
    )
      return;
    setPendingRevoke(true);
    try {
      if (
        !(await alertDialog({
          title: t("api-key:revoke.title"),
          description: t("api-key:revoke.description", {
            name: apiKey.name,
          }),
          cancelText: t("action.cancel"),
          confirmText: t("api-key:revoke.action"),
          variant: "destructive",
        }))
      )
        return;
      await onRevoke();
      toast.add({
        type: "success",
        title: t("api-key:toast.revoked_success"),
      });
    } catch (error) {
      toast.add({
        type: "error",
        title:
          error instanceof Error
            ? error.message
            : t("api-key:form.save_failed"),
      });
    } finally {
      setPendingRevoke(false);
    }
  };

  return (
    <Page
      variant="compact"
      title={t(apiKey ? "api-key:edit.title" : "api-key:create.title")}
      description={t(
        apiKey ? "api-key:edit.description" : "api-key:create.description",
      )}
      breadcrumbActions={[
        {
          label: t("api-key:title"),
          render: <Link to={listPath} search={listSearch} />,
        },
      ]}
      paginationActions={createdKey ? undefined : paginationActions}
      secondaryActions={
        apiKey && canWrite && onRevoke && canRevoke && !isRevoked
          ? [
              {
                label: t("api-key:revoke.action"),
                destructive: true,
                disabled: submitting || pendingRevoke,
                loading: pendingRevoke,
                onAction: () => handleRevoke(),
              },
            ]
          : undefined
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          void submitForm(event, form, !canSave || pendingRevoke);
        }}
      >
        <PageLayout>
          <PageLayoutSection>
            <Card>
              <CardContent>
                <FormLayout>
                  {createdKey && (
                    <FormLayoutItem>
                      <Alert>
                        <AlertTriangle />
                        <AlertTitle>{t("api-key:created.warning")}</AlertTitle>
                        <AlertDescription>
                          {t("api-key:created.description")}
                        </AlertDescription>
                      </Alert>
                    </FormLayoutItem>
                  )}
                  {memberOptions && !apiKey && (
                    <FormLayoutItem>
                      <ApiKeyMemberSelectionField
                        id={`${formId}-owner-label`}
                        value={memberSelection}
                        onChange={(value) => {
                          setMemberSelection(value);
                          form.setErrorMap({ onSubmit: undefined });
                        }}
                        disabled={!canWrite || submitting || pendingRevoke}
                        canSelectServiceAccount={
                          canCreateWorkspaceServiceAccount ||
                          memberOptions.length > 0
                        }
                      />
                    </FormLayoutItem>
                  )}
                  <FormLayoutItem>
                    <form.Field name="name">
                      {(field) => (
                        <Input
                          name={field.name}
                          value={field.state.value}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                          onBlur={() => handleFieldBlur(field)}
                          error={getFormErrorMessage(field.state.meta.errors)}
                          id={`${formId}-name`}
                          label={t("api-key:form.name.label")}
                          placeholder={t("api-key:form.name.placeholder")}
                          disabled={
                            isRevoked ||
                            !canEditName ||
                            submitting ||
                            pendingRevoke
                          }
                        />
                      )}
                    </form.Field>
                  </FormLayoutItem>
                  {accountOptions &&
                    !apiKey &&
                    (systemOwner || memberSelection === "serviceAccount") && (
                      <FormLayoutItem>
                        <form.Field
                          name={systemOwner ? "systemAccountId" : "memberId"}
                        >
                          {(field) => (
                            <ApiKeyAccountField
                              id={`${formId}-member`}
                              scope={systemOwner ? "system" : "workspace"}
                              options={accountOptions}
                              value={field.state.value}
                              onChange={(id) => {
                                field.handleChange(id);
                                const allowed = systemOwner
                                  ? onSystemAccountChange?.(id)
                                  : undefined;
                                if (allowed)
                                  form.setFieldValue(
                                    "permissions",
                                    (permissions) =>
                                      permissions.filter((permission) =>
                                        allowed.some(
                                          (item) => item === permission,
                                        ),
                                      ),
                                  );
                              }}
                              disabled={
                                !canWrite || submitting || pendingRevoke
                              }
                              canCreate={canCreateAccount}
                            />
                          )}
                        </form.Field>
                      </FormLayoutItem>
                    )}
                  {apiKey && ownerName && (
                    <FormLayoutItem>
                      <Input
                        label={t("api-key:form.owner.label")}
                        value={ownerName}
                        disabled
                      />
                    </FormLayoutItem>
                  )}
                  {apiKey && (
                    <FormLayoutItem>
                      <ApiKeySecretField
                        id={`${formId}-key`}
                        secret={createdKey}
                        start={apiKey.start}
                        prefix={apiKey.prefix}
                      />
                    </FormLayoutItem>
                  )}
                  {apiKey && (
                    <FormLayoutItem>
                      <ApiKeyMetadata apiKey={apiKey} />
                    </FormLayoutItem>
                  )}
                </FormLayout>
              </CardContent>
            </Card>
          </PageLayoutSection>
          <PageLayoutSection>
            <Card>
              <CardContent>
                <FormLayout>
                  <FormLayoutItem>
                    <form.Field name="permissions">
                      {(field) => (
                        <PermissionCheckboxGroup
                          options={permissionOptions}
                          value={field.state.value}
                          onChange={field.handleChange}
                          disabled={
                            isRevoked ||
                            !canEditPermissions ||
                            submitting ||
                            pendingRevoke
                          }
                        />
                      )}
                    </form.Field>
                    <p className="text-muted-foreground text-sm">
                      {permissionsHint ?? t("api-key:form.permissions_hint")}
                    </p>
                  </FormLayoutItem>
                  {error && (
                    <FormLayoutItem>
                      <Alert variant="destructive">
                        <AlertDescription>{error}</AlertDescription>
                      </Alert>
                    </FormLayoutItem>
                  )}
                </FormLayout>
              </CardContent>
              {canSave && (
                <CardFooter>
                  <SubmitButton
                    formApi={form}
                    form={formId}
                    disabled={pendingRevoke}
                  >
                    {t(apiKey ? "action.save" : "action.create")}
                  </SubmitButton>
                </CardFooter>
              )}
            </Card>
          </PageLayoutSection>
        </PageLayout>
      </form>
    </Page>
  );
}
