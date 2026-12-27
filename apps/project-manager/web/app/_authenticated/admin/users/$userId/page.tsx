import dayjs from "dayjs";
import { useCallback, useState } from "react";
import { useForm, useSelector } from "@tanstack/react-form";
import { z } from "zod";
import { useLazyQuery, useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { t } from "i18next";
import { useTranslation } from "react-i18next";
import { QueryReadError } from "@/components/query-feedback";
import { defaultFormOptions, handleFieldBlur, submitForm } from "@/lib/form";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation";
import { Link } from "@/components/link";
import { useResourceNavigation } from "@/hooks/use-resource-navigation";
import { adminUserSearchSchema } from "@/schemas/admin-user-search-schema";
import { adminUsersResourceKey } from "@/lib/resource-keys";
import { createConnectionCursor } from "@/lib/graphql-connection";
import { getFormErrorMessage } from "@/lib/form-errors";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { FieldError } from "@/components/thread-ui/field/index.js";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { toast } from "@/components/thread-ui/toast";
import { useAbility } from "@/contexts/ability-context";
import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Badge } from "@/components/thread-ui/badge";
import { Button } from "@/components/thread-ui/button";
import { Page } from "@/components/thread-ui/page";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import { createAbilitySubject } from "@/lib/ability";
import { SubmitButton } from "@/components/form/submit-button";
import { Input } from "@/components/thread-ui/input";
import { useAuthUserContext } from "../../../contexts/auth-user-context";

import {
  GET_ADMIN_USER_NEIGHBORS,
  GET_USER_FROM_USER_ROUTE,
  SESSION_REVOKE_FROM_USER_ROUTE,
  USER_BAN_FROM_USER_ROUTE,
  USER_DELETE_FROM_USER_ROUTE,
  USER_IMPERSONATION_START_FROM_USER_ROUTE,
  USER_SESSIONS_REVOKE_FROM_USER_ROUTE,
  USER_UNBAN_FROM_USER_ROUTE,
} from "./user-operations.js";
import { UserProfile } from "./user-profile.js";
import { UserAccess } from "./user-access.js";
import { UserPassword } from "./user-password.js";
import type { ResourceNavigationQueryOptions } from "@/hooks/use-resource-navigation";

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

  const [userBan] = useMutation(USER_BAN_FROM_USER_ROUTE);
  const [userUnban, { loading: unbanning }] = useMutation(
    USER_UNBAN_FROM_USER_ROUTE,
  );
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
  const canBan = !!userSubject && ability.can("ban", userSubject);
  const canDelete = !!userSubject && ability.can("delete", userSubject);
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
        <UserProfile user={user} run={run} />
        <UserAccess
          user={user}
          run={run}
          userRoles={data.userRoles}
          userPermissions={data.userPermissions}
        />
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
        <UserPassword user={user} run={run} />{" "}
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
