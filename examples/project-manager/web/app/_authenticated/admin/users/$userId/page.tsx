import { useCallback, useState } from "react";
import { useForm, useSelector } from "@tanstack/react-form";
import { z } from "zod";
import { useLazyQuery, useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import dayjs from "dayjs";
import { t } from "i18next";
import { useTranslation } from "react-i18next";
import { QueryReadError } from "@/components/query-feedback";

import {
  defaultFormOptions,
  handleFieldBlur,
  resetFormAfterSave,
  submitForm,
} from "@/lib/form";
import { UserPermission, UserRole } from "@/gql/graphql";
import { usePasswordPolicy } from "@/hooks/use-password-policy";
import { useFormChanges, useSyncFormChanges } from "@/hooks/use-form-changes";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation";
import { Link } from "@/components/link";
import { useResourceNavigation } from "@/hooks/use-resource-navigation";
import { adminUserSearchSchema } from "@/schemas/admin-user-search-schema";
import { adminUsersResourceKey } from "@/lib/resource-keys";
import { createConnectionCursor } from "@/lib/graphql-connection";
import { getFormErrorMessage } from "@/lib/form-errors";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { toast } from "@/components/thread-ui/toast";
import { useAbility } from "@/contexts/ability-context";
import { PermissionCheckboxGroup } from "@/components/permission-checkbox-group";
import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Badge } from "@/components/thread-ui/badge";
import { Button } from "@/components/thread-ui/button";
import { RoleCheckboxGroup } from "@/components/role-checkbox-group";

import { Page } from "@/components/thread-ui/page";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { graphql } from "@/gql";
import { getPermissionOptions } from "@/lib/permissions";
import { createAbilitySubject } from "@/lib/ability";
import { SubmitButton } from "@/components/form/submit-button";
import { Input } from "@/components/thread-ui/input";
import { useAuthUserContext } from "../../../contexts/auth-user-context";
import type { ResourceNavigationQueryOptions } from "@/hooks/use-resource-navigation";

const GET_ADMIN_USER_NEIGHBORS = graphql(`
  query getAdminUserNeighbors(
    $cursor: String!
    $query: String
    $filter: UserFilter
    $orderBy: UserOrder
  ) {
    previous: users(
      last: 1
      before: $cursor
      query: $query
      filter: $filter
      orderBy: $orderBy
    ) {
      edges {
        cursor
        node {
          id
        }
      }
    }
    next: users(
      first: 1
      after: $cursor
      query: $query
      filter: $filter
      orderBy: $orderBy
    ) {
      edges {
        cursor
        node {
          id
        }
      }
    }
  }
`);

const GET_USER_FROM_USER_ROUTE = graphql(`
  query getUserFromUserRoute(
    $id: ID!
    $sessionsAfter: String
    $includeSessions: Boolean! = false
    $includeRoles: Boolean! = false
    $includePermissions: Boolean! = false
  ) {
    user(id: $id) {
      id
      name
      email
      emailVerified
      image
      roles
      permissions
      banned
      banReason
      banExpiresAt
      createdAt
      updatedAt
      sessions(
        first: 20
        after: $sessionsAfter
        orderBy: { field: CREATED_AT, direction: DESC }
      ) @include(if: $includeSessions) {
        pageInfo {
          hasNextPage
          endCursor
        }
        edges {
          node {
            id
            expiresAt
            ipAddress
            userAgent
            createdAt
          }
        }
      }
    }
    userRoles @include(if: $includeRoles) {
      role
      grantable
    }
    userPermissions @include(if: $includePermissions) {
      permission
      grantable
    }
  }
`);

const USER_UPDATE_FROM_USER_ROUTE = graphql(`
  mutation userUpdateFromUserRoute($id: ID!, $input: UserUpdateInput!) {
    userUpdate(id: $id, input: $input) {
      id
    }
  }
`);

const USER_PERMISSIONS_SET_FROM_USER_ROUTE = graphql(`
  mutation userPermissionsSetFromUserRoute(
    $id: ID!
    $input: UserPermissionsSetInput!
  ) {
    userPermissionsSet(id: $id, input: $input) {
      id
    }
  }
`);

const USER_ROLES_SET_FROM_USER_ROUTE = graphql(`
  mutation userRolesSetFromUserRoute($id: ID!, $input: UserRolesSetInput!) {
    userRolesSet(id: $id, input: $input) {
      id
    }
  }
`);

const USER_BAN_FROM_USER_ROUTE = graphql(`
  mutation userBanFromUserRoute($id: ID!, $input: UserBanInput) {
    userBan(id: $id, input: $input) {
      id
    }
  }
`);

const USER_UNBAN_FROM_USER_ROUTE = graphql(`
  mutation userUnbanFromUserRoute($id: ID!) {
    userUnban(id: $id) {
      id
    }
  }
`);

const USER_PASSWORD_SET_FROM_USER_ROUTE = graphql(`
  mutation userPasswordSetFromUserRoute(
    $id: ID!
    $input: UserPasswordSetInput!
  ) {
    userPasswordSet(id: $id, input: $input)
  }
`);

const SESSION_REVOKE_FROM_USER_ROUTE = graphql(`
  mutation sessionRevokeFromUserRoute($userId: ID!, $id: ID!) {
    sessionRevoke(userId: $userId, id: $id)
  }
`);

const USER_SESSIONS_REVOKE_FROM_USER_ROUTE = graphql(`
  mutation userSessionsRevokeFromUserRoute($userId: ID!) {
    userSessionsRevoke(userId: $userId)
  }
`);

const USER_DELETE_FROM_USER_ROUTE = graphql(`
  mutation userDeleteFromUserRoute($id: ID!) {
    userDelete(id: $id) {
      id
    }
  }
`);

const USER_IMPERSONATION_START_FROM_USER_ROUTE = graphql(`
  mutation userImpersonationStartFromUserRoute($id: ID!) {
    userImpersonationStart(id: $id) {
      id
    }
  }
`);

export const Route = createFileRoute("/_authenticated/admin/users/$userId/")({
  component: AdminUserPage,
  beforeLoad: async ({
    context: { ability, apolloClient },
    params: { userId },
  }) => {
    if (!ability.can("read", "User")) throw redirect({ to: "/admin/users" });
    const { data } = await apolloClient.query({
      query: GET_USER_FROM_USER_ROUTE,
      variables: { id: userId },
    });
    if (
      !data?.user ||
      !ability.can("read", createAbilitySubject("User", data.user))
    )
      throw redirect({ to: "/admin/users" });
    return { title: t("admin:user.title"), user: data.user };
  },
});

function AdminUserPage() {
  const { userId } = Route.useParams();
  return <AdminUserDetails key={userId} />;
}

function AdminUserDetails() {
  const { passwordSchema } = usePasswordPolicy();
  const { t } = useTranslation();
  const { userId } = Route.useParams();
  const { user: initialUser } = Route.useRouteContext();
  const navigate = useNavigate();
  const currentUser = useAuthUserContext();
  const ability = useAbility();
  const { data, loading, error, refetch, fetchMore } = useQuery(
    GET_USER_FROM_USER_ROUTE,
    {
      fetchPolicy: "network-only",
      variables: {
        id: userId,
        includeSessions:
          currentUser.id === userId || ability.can("read", "Session"),
        includeRoles: ability.can("set-roles", "User"),
        includePermissions: ability.can("set-permissions", "User"),
      },
    },
  );
  const user = data?.user;
  const navigationRecord = user ?? initialUser;
  const [loadNeighbors] = useLazyQuery(GET_ADMIN_USER_NEIGHBORS, {
    fetchPolicy: "network-only",
  });
  const navigation = useResourceNavigation({
    key: [currentUser.id, ...adminUsersResourceKey],
    searchSchema: adminUserSearchSchema,
    query: useCallback(
      async ({
        search,
      }: ResourceNavigationQueryOptions<typeof adminUserSearchSchema>) => {
        const { query, filter, orderBy } = search;
        const { data } = await loadNeighbors({
          variables: {
            query,
            filter,
            orderBy,
            cursor: createConnectionCursor(navigationRecord, search),
          },
        });
        if (!data) return undefined;
        return {
          previousEdge: data.previous.edges[0],
          nextEdge: data.next.edges[0],
        };
      },
      [navigationRecord, loadNeighbors],
    ),
  });
  const { previousEdge, nextEdge, backSearch } = navigation;
  const sessions = data?.user?.sessions?.edges.map(({ node }) => node) ?? [];
  const [revokingSessionId, setRevokingSessionId] = useState<string>();

  const [userUpdate] = useMutation(USER_UPDATE_FROM_USER_ROUTE);
  const [userPermissionsSet] = useMutation(
    USER_PERMISSIONS_SET_FROM_USER_ROUTE,
  );
  const [userRolesSet] = useMutation(USER_ROLES_SET_FROM_USER_ROUTE);
  const [userBan] = useMutation(USER_BAN_FROM_USER_ROUTE);
  const [userUnban, { loading: unbanning }] = useMutation(
    USER_UNBAN_FROM_USER_ROUTE,
  );
  const [userPasswordSet] = useMutation(USER_PASSWORD_SET_FROM_USER_ROUTE);
  const [sessionRevoke] = useMutation(SESSION_REVOKE_FROM_USER_ROUTE);
  const [userSessionsRevoke, { loading: revokingSessions }] = useMutation(
    USER_SESSIONS_REVOKE_FROM_USER_ROUTE,
  );
  const [userDelete, { loading: deleting }] = useMutation(
    USER_DELETE_FROM_USER_ROUTE,
  );
  const [userImpersonationStart, { loading: impersonating }] = useMutation(
    USER_IMPERSONATION_START_FROM_USER_ROUTE,
  );

  const userSubject = user ? createAbilitySubject("User", user) : undefined;
  const canSetRoles = !!userSubject && ability.can("set-roles", userSubject);
  const canSetPermissions =
    !!userSubject && ability.can("set-permissions", userSubject);
  const canUpdate = !!userSubject && ability.can("update", userSubject);
  const canSetEmail =
    !!userSubject && canUpdate && ability.can("set-email", userSubject);
  const canBan = !!userSubject && ability.can("ban", userSubject);
  const canDelete = !!userSubject && ability.can("delete", userSubject);
  const canSetPassword =
    !!userSubject && ability.can("set-password", userSubject);
  const canRevokeSessions = ability.can("revoke", "Session");

  const run = async (operation: () => Promise<unknown>, message: string) => {
    try {
      await operation();
      if (userId === currentUser.id) {
        // Rebuild auth providers; self-updates may revoke abilities or the session.
        window.location.assign("/user/workspaces");
        return;
      }
      await refreshAfterMutation(() => refetch(), { retryInPage: true });
      toast.add({ type: "success", title: message });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : t("admin:failed");
      toast.add({ type: "error", title: message });
      return message;
    }
  };

  const canGrantRoles = (roles: Array<UserRole>) =>
    roles.length > 0 &&
    roles.every((role) =>
      data?.userRoles?.some(
        (option) => option.role === role && option.grantable,
      ),
    );
  const canGrantPermissions = (permissions: Array<UserPermission>) =>
    permissions.every((permission) =>
      data?.userPermissions?.some(
        (option) => option.permission === permission && option.grantable,
      ),
    );

  const profileChanges = useFormChanges(
    {
      name: (user ?? initialUser).name.trim(),
      email: (user ?? initialUser).email,
      emailVerified: (user ?? initialUser).emailVerified,
    },
    {
      revision: (user ?? initialUser).updatedAt,
      normalize: (values) => ({
        ...values,
        name: values.name.trim(),
        email: values.email.trim(),
      }),
    },
  );
  const profileForm = useForm({
    ...defaultFormOptions,
    defaultValues: profileChanges.defaultValues,
    validators: {
      onDynamic: z.object({
        name: z
          .string()
          .trim()
          .min(1, t("auth:form.name.required"))
          .max(255, t("common:validation.max_length", { max: 255 })),
        email: z
          .string()
          .trim()
          .email(t("auth:form.email.invalid"))
          .max(255, t("auth:form.email.invalid")),
        emailVerified: z.boolean(),
      }),
    },

    onSubmit: async ({ value, formApi }) => {
      if (!canUpdate) return;
      const values = profileChanges.normalize(value);
      const changes = profileChanges.getChanges(values);
      const input = {
        ...(changes.name !== undefined ? { name: changes.name } : {}),
        ...(canSetEmail && changes.email !== undefined
          ? { email: changes.email }
          : {}),
        ...(canSetEmail && changes.emailVerified !== undefined
          ? { emailVerified: changes.emailVerified }
          : {}),
      };
      if (!Object.keys(input).length) return;
      const error = await run(
        () =>
          userUpdate({
            variables: {
              id: userId,
              input,
            },
          }),
        t("admin:user.profile.success"),
      );
      if (error) formApi.setErrorMap({ onSubmit: { form: error, fields: {} } });
      else {
        profileChanges.accept(values);
        resetFormAfterSave(formApi, value, values);
      }
    },
  });
  useSyncFormChanges(profileForm, profileChanges);
  const roleChanges = useFormChanges(
    { roles: (user ?? initialUser).roles },
    { revision: (user ?? initialUser).updatedAt, setFields: ["roles"] },
  );
  const rolesForm = useForm({
    ...defaultFormOptions,
    defaultValues: roleChanges.defaultValues,
    validators: {
      onDynamic: z.object({
        roles: z
          .array(z.enum(UserRole))
          .refine(canGrantRoles, t("admin:user.roles.invalid")),
      }),
    },

    onSubmit: async ({ value, formApi }) => {
      if (!canSetRoles || !canGrantRoles(value.roles)) return;
      if (!roleChanges.getChanges(value).roles) return;
      const error = await run(
        () => userRolesSet({ variables: { id: userId, input: value } }),
        t("admin:user.roles.success"),
      );
      if (error) formApi.setErrorMap({ onSubmit: { form: error, fields: {} } });
      else {
        roleChanges.accept(value);
        resetFormAfterSave(formApi, value);
      }
    },
  });
  useSyncFormChanges(rolesForm, roleChanges);
  const permissionChanges = useFormChanges(
    { permissions: (user ?? initialUser).permissions },
    { revision: (user ?? initialUser).updatedAt, setFields: ["permissions"] },
  );
  const permissionsForm = useForm({
    ...defaultFormOptions,
    defaultValues: permissionChanges.defaultValues,
    validators: {
      onDynamic: z.object({
        permissions: z
          .array(z.enum(UserPermission))
          .refine(canGrantPermissions, t("admin:user.permissions.invalid")),
      }),
    },

    onSubmit: async ({ value, formApi }) => {
      if (!canSetPermissions || !canGrantPermissions(value.permissions)) return;
      if (!permissionChanges.getChanges(value).permissions) return;
      const error = await run(
        () => userPermissionsSet({ variables: { id: userId, input: value } }),
        t("admin:user.permissions.success"),
      );
      if (error) formApi.setErrorMap({ onSubmit: { form: error, fields: {} } });
      else {
        permissionChanges.accept(value);
        resetFormAfterSave(formApi, value);
      }
    },
  });
  useSyncFormChanges(permissionsForm, permissionChanges);
  const passwordForm = useForm({
    ...defaultFormOptions,
    defaultValues: { password: "" },
    validators: {
      onDynamic: z.object({
        password: passwordSchema,
      }),
    },

    onSubmit: async ({ value, formApi }) => {
      if (!canSetPassword) return;
      const error = await run(
        () => userPasswordSet({ variables: { id: userId, input: value } }),
        t("admin:user.password.success"),
      );
      if (error) formApi.setErrorMap({ onSubmit: { form: error, fields: {} } });
      else formApi.reset();
    },
  });
  const banForm = useForm({
    ...defaultFormOptions,
    defaultValues: { reason: user?.banReason ?? "" },
    validators: {
      onDynamic: z.object({
        reason: z
          .string()
          .max(255, t("common:validation.max_length", { max: 255 })),
      }),
    },

    onSubmit: async ({ value, formApi }) => {
      if (!canBan || userId === currentUser.id || user?.banned) return;
      const error = await run(
        () =>
          userBan({
            variables: {
              id: userId,
              input: { reason: value.reason || undefined },
            },
          }),
        t("admin:user.ban.banned"),
      );
      if (error) formApi.setErrorMap({ onSubmit: { form: error, fields: {} } });
      else formApi.reset(value);
    },
  });

  const banning = useSelector(banForm.store, (state) => state.isSubmitting);

  if (error) {
    return (
      <Page variant="compact" title={t("admin:user.title")}>
        <QueryReadError retry={refetch} />
      </Page>
    );
  }
  if (loading && !user) {
    return <Page variant="compact" title={t("admin:user.loading")} />;
  }
  if (!user) {
    return <Page variant="compact" title={t("admin:user.not_found")} />;
  }

  return (
    <Page
      variant="compact"
      title={user.name}
      description={user.email}
      breadcrumbActions={[
        {
          label: t("admin:users.title"),
          render: <Link to={"/admin/users"} search={backSearch} />,
        },
      ]}
      paginationActions={{
        previous: {
          disabled: !previousEdge,
          render: previousEdge ? (
            <Link to={"/admin/users/" + previousEdge.node.id} />
          ) : undefined,
        },
        next: {
          disabled: !nextEdge,
          render: nextEdge ? (
            <Link to={"/admin/users/" + nextEdge.node.id} />
          ) : undefined,
        },
      }}
      secondaryActions={[
        ...(user.id !== currentUser.id &&
        ability.can("impersonate", createAbilitySubject("User", user))
          ? [
              {
                label: t("admin:impersonation.start"),
                loading: impersonating,
                onAction: async () => {
                  try {
                    await userImpersonationStart({
                      variables: { id: user.id },
                    });
                    window.location.assign("/user");
                  } catch (error) {
                    toast.add({
                      type: "error",
                      title:
                        error instanceof Error
                          ? error.message
                          : t("admin:impersonation.failed"),
                    });
                  }
                },
              },
            ]
          : []),
        ...(canDelete && currentUser.id !== userId
          ? [
              {
                label: t("action.delete"),
                destructive: true,
                disabled: deleting || banning || unbanning,
                loading: deleting,
                onAction: async () => {
                  const confirmed = await alertDialog({
                    title: t("admin:user.delete.confirm_title"),
                    description: t("admin:user.delete.confirm_description"),
                    confirmText: t("action.delete"),
                    cancelText: t("action.cancel"),
                    variant: "destructive",
                  });
                  if (!confirmed) return;
                  try {
                    await userDelete({ variables: { id: userId } });
                    await navigate({ to: "/admin/users", search: backSearch });
                    toast.add({
                      type: "success",
                      title: t("admin:user.delete.success"),
                    });
                  } catch (error) {
                    toast.add({
                      type: "error",
                      title:
                        error instanceof Error
                          ? error.message
                          : t("admin:failed"),
                    });
                  }
                },
              },
            ]
          : []),
      ]}
    >
      <PageLayout>
        <PageLayoutSection>
          <Card>
            <CardHeader>
              <CardTitle>{t("admin:user.profile.title")}</CardTitle>
              <CardDescription>
                {t("admin:user.profile.description")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                id="admin-user-profile-form"
                noValidate
                onSubmit={(event) => {
                  void submitForm(event, profileForm);
                }}
              >
                <FormLayout>
                  <FormLayoutItem>
                    <profileForm.Field name="name">
                      {(field) => (
                        <Input
                          name={field.name}
                          value={field.state.value}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                          onBlur={() => handleFieldBlur(field)}
                          error={getFormErrorMessage(field.state.meta.errors)}
                          label={t("admin:users.table.name")}
                          disabled={!canUpdate}
                        />
                      )}
                    </profileForm.Field>
                  </FormLayoutItem>
                  <FormLayoutItem>
                    <profileForm.Field name="email">
                      {(field) => (
                        <Input
                          name={field.name}
                          value={field.state.value}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                          onBlur={() => handleFieldBlur(field)}
                          error={getFormErrorMessage(field.state.meta.errors)}
                          type="email"
                          label={t("admin:users.table.email")}
                          disabled={!canSetEmail}
                        />
                      )}
                    </profileForm.Field>
                  </FormLayoutItem>
                  <FormLayoutItem>
                    <Field
                      orientation="horizontal"
                      data-disabled={!canSetEmail}
                    >
                      <profileForm.Field name="emailVerified">
                        {(field) => (
                          <Checkbox
                            id="admin-user-email-verified"
                            checked={field.state.value}
                            disabled={!canSetEmail}
                            onCheckedChange={field.handleChange}
                          />
                        )}
                      </profileForm.Field>
                      <FieldLabel htmlFor="admin-user-email-verified">
                        {t("admin:user.profile.email_verified")}
                      </FieldLabel>
                    </Field>
                  </FormLayoutItem>
                  <profileForm.Subscribe
                    selector={(state) => getFormErrorMessage(state.errors)}
                  >
                    {(error) =>
                      error ? (
                        <FormLayoutItem>
                          <FieldError>{error}</FieldError>
                        </FormLayoutItem>
                      ) : null
                    }
                  </profileForm.Subscribe>
                </FormLayout>
              </form>
            </CardContent>
            <CardFooter>
              <SubmitButton
                formApi={profileForm}
                disabled={!canUpdate}
                form="admin-user-profile-form"
              >
                {t("action.save")}
              </SubmitButton>
            </CardFooter>
          </Card>
        </PageLayoutSection>

        <PageLayoutSection>
          <Card>
            <CardHeader>
              <CardTitle>{t("admin:user.roles.title")}</CardTitle>
              <CardDescription>
                {t("admin:user.roles.description")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                id="admin-user-roles-form"
                noValidate
                onSubmit={(event) => {
                  void submitForm(event, rolesForm);
                }}
              >
                <FormLayout>
                  <FormLayoutItem>
                    <rolesForm.Field name="roles">
                      {(field) => (
                        <>
                          <RoleCheckboxGroup
                            label={t("admin:user.roles.label")}
                            options={data?.userRoles ?? []}
                            value={field.state.value}
                            disabled={!canSetRoles}
                            onValueChange={field.handleChange}
                          />
                          <FieldError>
                            {getFormErrorMessage(field.state.meta.errors)}
                          </FieldError>
                        </>
                      )}
                    </rolesForm.Field>
                  </FormLayoutItem>
                  <rolesForm.Subscribe
                    selector={(state) => getFormErrorMessage(state.errors)}
                  >
                    {(error) =>
                      error ? (
                        <FormLayoutItem>
                          <FieldError>{error}</FieldError>
                        </FormLayoutItem>
                      ) : null
                    }
                  </rolesForm.Subscribe>
                </FormLayout>
              </form>
            </CardContent>
            <CardFooter>
              <SubmitButton
                formApi={rolesForm}
                disabled={!canSetRoles}
                form="admin-user-roles-form"
              >
                {t("action.save")}
              </SubmitButton>
            </CardFooter>
          </Card>
        </PageLayoutSection>

        <PageLayoutSection>
          <Card>
            <CardHeader>
              <CardTitle>{t("admin:user.permissions.title")}</CardTitle>
              <CardDescription>
                {t("admin:user.permissions.description")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                id="admin-user-permissions-form"
                noValidate
                onSubmit={(event) => {
                  void submitForm(event, permissionsForm);
                }}
              >
                <FormLayout>
                  <FormLayoutItem>
                    <permissionsForm.Field name="permissions">
                      {(field) => (
                        <>
                          <PermissionCheckboxGroup
                            options={getPermissionOptions(
                              data?.userPermissions ?? [],
                            )}
                            value={field.state.value}
                            disabled={!canSetPermissions}
                            onChange={field.handleChange}
                          />
                          <FieldError>
                            {getFormErrorMessage(field.state.meta.errors)}
                          </FieldError>
                        </>
                      )}
                    </permissionsForm.Field>
                  </FormLayoutItem>
                  <permissionsForm.Subscribe
                    selector={(state) => getFormErrorMessage(state.errors)}
                  >
                    {(error) =>
                      error ? (
                        <FormLayoutItem>
                          <FieldError>{error}</FieldError>
                        </FormLayoutItem>
                      ) : null
                    }
                  </permissionsForm.Subscribe>
                </FormLayout>
              </form>
            </CardContent>
            <CardFooter>
              <SubmitButton
                formApi={permissionsForm}
                disabled={!canSetPermissions}
                form="admin-user-permissions-form"
              >
                {t("action.save")}
              </SubmitButton>
            </CardFooter>
          </Card>
        </PageLayoutSection>

        <PageLayoutSection>
          <Card>
            <CardHeader>
              <CardTitle>{t("admin:user.sessions.title")}</CardTitle>
              <CardDescription>
                {t("admin:user.sessions.description")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {sessions.map((session) => (
                  <div
                    key={session.id}
                    className="flex items-center justify-between gap-4 border-b py-3 last:border-0"
                  >
                    <div>
                      <p className="text-sm font-medium">
                        {session.userAgent ?? t("admin:user.sessions.unknown")}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {session.ipAddress ?? "—"} ·{" "}
                        {dayjs(session.createdAt).format("YYYY-MM-DD HH:mm")}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={revokingSessionId === session.id}
                      disabled={!canRevokeSessions}
                      onClick={async () => {
                        setRevokingSessionId(session.id);
                        await run(
                          () =>
                            sessionRevoke({
                              variables: { userId, id: session.id },
                            }),
                          t("admin:user.sessions.revoked"),
                        );
                        setRevokingSessionId(undefined);
                      }}
                    >
                      {t("admin:user.sessions.revoke")}
                    </Button>
                  </div>
                ))}
                {user?.sessions?.pageInfo.hasNextPage && (
                  <Button
                    variant="outline"
                    loading={loading}
                    onClick={() =>
                      fetchMore({
                        variables: {
                          sessionsAfter: user.sessions?.pageInfo.endCursor,
                        },
                        updateQuery: (previous, { fetchMoreResult }) => ({
                          ...fetchMoreResult,
                          user:
                            fetchMoreResult.user?.sessions &&
                            previous.user?.sessions
                              ? {
                                  ...fetchMoreResult.user,
                                  sessions: {
                                    ...fetchMoreResult.user.sessions,
                                    edges: [
                                      ...previous.user.sessions.edges,
                                      ...fetchMoreResult.user.sessions.edges,
                                    ],
                                  },
                                }
                              : fetchMoreResult.user,
                        }),
                      }).catch(() => {
                        toast.add({
                          type: "error",
                          title: t("common:query.failed"),
                        });
                      })
                    }
                  >
                    {t("action.load_more")}
                  </Button>
                )}
              </div>
            </CardContent>
            <CardFooter>
              <Button
                variant="outline"
                disabled={!canRevokeSessions || sessions.length === 0}
                loading={revokingSessions}
                onClick={() =>
                  run(
                    () => userSessionsRevoke({ variables: { userId } }),
                    t("admin:user.sessions.revoked_all"),
                  )
                }
              >
                {t("admin:user.sessions.revoke_all")}
              </Button>
            </CardFooter>
          </Card>
        </PageLayoutSection>

        <PageLayoutSection>
          <Card>
            <CardHeader>
              <CardTitle>{t("admin:user.password.title")}</CardTitle>
              <CardDescription>
                {t("admin:user.password.description")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                id="admin-user-password-form"
                noValidate
                onSubmit={(event) => {
                  void submitForm(event, passwordForm);
                }}
              >
                <FormLayout>
                  <FormLayoutItem>
                    <passwordForm.Field name="password">
                      {(field) => (
                        <Input
                          name={field.name}
                          value={field.state.value}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                          onBlur={() => handleFieldBlur(field)}
                          error={getFormErrorMessage(field.state.meta.errors)}
                          type="password"
                          label={t("admin:user.password.new")}
                          disabled={!canSetPassword}
                        />
                      )}
                    </passwordForm.Field>
                  </FormLayoutItem>
                  <passwordForm.Subscribe
                    selector={(state) => getFormErrorMessage(state.errors)}
                  >
                    {(error) =>
                      error ? (
                        <FormLayoutItem>
                          <FieldError>{error}</FieldError>
                        </FormLayoutItem>
                      ) : null
                    }
                  </passwordForm.Subscribe>
                </FormLayout>
              </form>
            </CardContent>
            <CardFooter>
              <SubmitButton
                formApi={passwordForm}
                disabled={!canSetPassword}
                form="admin-user-password-form"
              >
                {t("admin:user.password.action")}
              </SubmitButton>
            </CardFooter>
          </Card>
        </PageLayoutSection>

        <PageLayoutSection>
          <Card>
            <CardHeader>
              <CardTitle>
                {user.banned
                  ? t("admin:user.ban.unban_title")
                  : t("admin:user.ban.title")}
              </CardTitle>
              <CardDescription>
                {t("admin:user.ban.description")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                id="admin-user-ban-form"
                noValidate
                onSubmit={(event) => {
                  void submitForm(event, banForm);
                }}
              >
                <FormLayout>
                  <FormLayoutItem>
                    {user.banned ? (
                      <Badge color="red">
                        {user.banReason || t("admin:users.banned")}
                      </Badge>
                    ) : (
                      <banForm.Field name="reason">
                        {(field) => (
                          <Input
                            name={field.name}
                            value={field.state.value}
                            onChange={(event) =>
                              field.handleChange(event.target.value)
                            }
                            onBlur={() => handleFieldBlur(field)}
                            error={getFormErrorMessage(field.state.meta.errors)}
                            label={t("admin:user.ban.reason")}
                            disabled={!canBan}
                          />
                        )}
                      </banForm.Field>
                    )}
                  </FormLayoutItem>
                  <banForm.Subscribe
                    selector={(state) => getFormErrorMessage(state.errors)}
                  >
                    {(error) =>
                      error ? (
                        <FormLayoutItem>
                          <FieldError>{error}</FieldError>
                        </FormLayoutItem>
                      ) : null
                    }
                  </banForm.Subscribe>
                </FormLayout>
              </form>
            </CardContent>
            <CardFooter>
              {user.banned ? (
                <Button
                  loading={unbanning}
                  disabled={!canBan}
                  onClick={() =>
                    run(
                      () => userUnban({ variables: { id: userId } }),
                      t("admin:user.ban.unbanned"),
                    )
                  }
                >
                  {t("admin:user.ban.unban")}
                </Button>
              ) : (
                <SubmitButton
                  formApi={banForm}
                  variant="destructive"
                  disabled={!canBan || currentUser.id === userId}
                  form="admin-user-ban-form"
                >
                  {t("admin:user.ban.action")}
                </SubmitButton>
              )}
            </CardFooter>
          </Card>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
