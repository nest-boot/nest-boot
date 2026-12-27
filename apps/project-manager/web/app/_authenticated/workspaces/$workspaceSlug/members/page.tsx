import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@apollo/client/react";
import {
  createFileRoute,
  redirect,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import dayjs from "dayjs";
import { t } from "i18next";
import { useTranslation } from "react-i18next";
import { twMerge } from "tailwind-variants";
import { useListSort } from "@/hooks/use-list-sort.js";

import { ListReadError, QueryLoading } from "@/components/query-feedback";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context";
import { getWorkspaceMembersResourceKey } from "@/lib/resource-keys";
import { workspaceMemberSearchSchema } from "@/schemas/workspace-member-search-schema";
import { useResourceNavigation } from "@/hooks/use-resource-navigation";
import { Link } from "@/components/link";
import { toast } from "@/components/thread-ui/toast";
import { useAbility } from "@/contexts/ability-context";
import { Button } from "@/components/thread-ui/button";
import { DataFilter } from "@/components/thread-ui/data-filter";
import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Page } from "@/components/thread-ui/page";
import {
  DataTable,
  createDataTableColumnHelper,
} from "@/components/thread-ui/data-table";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import { WorkspaceMemberStatus, WorkspaceMemberType } from "@/gql/graphql";
import {
  getListSearch,
  getNextSearch,
  getPreviousSearch,
} from "@/lib/graphql-connection";
import { truncateEmail } from "@/utils/truncate-email";
import { Badge } from "@/components/thread-ui/badge";
import { getRolesLabel } from "@/utils/get-role-label";
import { createAbilitySubject } from "@/lib/ability";
import {
  GET_WORKSPACE_MEMBERS_FROM_WORKSPACE_MEMBERS_ROUTE,
  WORKSPACE_INVITATION_CANCEL_FROM_WORKSPACE_MEMBERS_ROUTE,
} from "./member-operations.js";
import type { DataFilterField } from "@/components/thread-ui/data-filter";

const getStatusLabel = (status: WorkspaceMemberStatus | null | undefined) => {
  if (!status) return null;

  switch (status) {
    case WorkspaceMemberStatus.ACTIVE:
      return t("workspace-member:status.active");
    case WorkspaceMemberStatus.DISABLED:
      return t("workspace-member:status.disabled");
    default:
      return status;
  }
};

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/members/",
)({
  component: ScopedWorkspaceMembersComponent,
  beforeLoad: ({ context, params }) => {
    if (!context.ability.can("read", "WorkspaceMember")) {
      throw redirect({ to: "/workspaces/$workspaceSlug", params });
    }
  },
  validateSearch: workspaceMemberSearchSchema,
});

function ScopedWorkspaceMembersComponent() {
  const { workspaceSlug } = Route.useParams();
  return <WorkspaceMembersComponent key={workspaceSlug} />;
}

function WorkspaceMembersComponent() {
  const { t, i18n } = useTranslation();
  const joined = t("workspace-member:table.joined");
  const sort = useListSort(["CREATED_AT", "ID"], { CREATED_AT: joined });
  const search = Route.useSearch();
  const { workspaceSlug } = Route.useParams();
  const {
    selectedWorkspace: { id: workspaceId },
  } = Route.useRouteContext();
  const currentUser = useAuthUserContext();
  useResourceNavigation({
    key: [currentUser.id, ...getWorkspaceMembersResourceKey(workspaceId)],
    searchSchema: workspaceMemberSearchSchema,
    search,
  });
  const navigate = useNavigate();
  function detail(id: string) {
    return {
      to: "/workspaces/$workspaceSlug/members/$memberId" as const,
      params: { workspaceSlug, memberId: id },
    };
  }
  const location = useLocation();

  const ability = useAbility();
  const canReadWorkspaceInvitations = ability.can(
    "read",
    "WorkspaceInvitation",
  );
  const canCreateWorkspaceInvitation = ability.can(
    "write",
    "WorkspaceInvitation",
  );
  const canCreateWorkspaceServiceAccount = ability.can(
    "write",
    createAbilitySubject("WorkspaceMember", {
      workspaceId,
      type: WorkspaceMemberType.SERVICE_ACCOUNT,
    }),
  );
  const canCancelWorkspaceInvitation = ability.can(
    "write",
    "WorkspaceInvitation",
  );
  const canEditWorkspaceMember = (member: object) =>
    ["write", "set-roles", "set-permissions"].some((action) =>
      ability.can(action, createAbilitySubject("WorkspaceMember", member)),
    );

  const query = search?.query ?? "";
  const filterValues = (search?.filter ?? {}) as Record<string, unknown>;

  const [invitationPage, setWorkspaceInvitationPage] = useState<{
    first?: number;
    last?: number;
    after?: string;
    before?: string;
  }>({ first: 20 });

  const { data, error, loading, refetch } = useQuery(
    GET_WORKSPACE_MEMBERS_FROM_WORKSPACE_MEMBERS_ROUTE,
    {
      fetchPolicy: "network-only",
      skip: !ability.can("read", "WorkspaceMember"),
      variables: {
        includeWorkspaceInvitations: canReadWorkspaceInvitations,
        invitationFirst: invitationPage.first,
        invitationLast: invitationPage.last,
        invitationAfter: invitationPage.after,
        invitationBefore: invitationPage.before,
        invitationFilter: { status: { $eq: "PENDING" } },
        ...search,
      },
    },
  );

  const members =
    data?.selectedWorkspace?.members.edges.map((edge) => edge.node) ?? [];
  const pendingWorkspaceInvitations =
    data?.selectedWorkspace?.invitations?.edges.map(({ node }) => node) ?? [];
  const invitationPageInfo = data?.selectedWorkspace?.invitations?.pageInfo;
  const pageInfo = data?.selectedWorkspace?.members.pageInfo;

  const membersColumnHelper =
    createDataTableColumnHelper<(typeof members)[number]>();
  const filters: Array<DataFilterField> = useMemo(() => {
    return [
      {
        label: t("common:field.person_name"),
        field: "name",
        type: "input",
        maxLength: 255,
        placeholder: t("workspace-member:filter.items.name.placeholder"),
        operators: ["$eq"],
        defaultOperator: "$eq",
      },
      {
        label: t("common:field.email"),
        field: "email",
        type: "input",
        maxLength: 255,
        placeholder: t("workspace-member:filter.items.email.placeholder"),
        operators: ["$eq"],
        defaultOperator: "$eq",
      },
      {
        label: t("workspace-member:table.type"),
        field: "type",
        type: "select",
        options: Object.values(WorkspaceMemberType).map((type) => ({
          value: type,
          label:
            type === WorkspaceMemberType.SERVICE_ACCOUNT
              ? t("workspace-member:type.service_account")
              : t("workspace-member:type.user"),
        })),
        operators: ["$in"],
        defaultOperator: "$in",
      },
      {
        label: t("common:field.status"),
        field: "status",
        type: "select",
        options: Object.values(WorkspaceMemberStatus).map((status) => ({
          label: getStatusLabel(status) ?? status,
          value: status,
        })),
        operators: ["$in"],
        defaultOperator: "$in",
      },
      {
        label: joined,
        field: "created_at",
        type: "date-picker",
        max: dayjs().toISOString(),
        operators: ["$gte", "$lte"],
        defaultOperator: "$gte",
      },
    ];
  }, [joined, t]);

  const [
    workspaceInvitationCancel,
    { loading: cancelWorkspaceInvitationLoading },
  ] = useMutation(WORKSPACE_INVITATION_CANCEL_FROM_WORKSPACE_MEMBERS_ROUTE);

  const handleCopyWorkspaceInvitation = async (invitationId: string) => {
    const link = `${window.location.origin}/invite?invitationId=${invitationId}`;
    await navigator.clipboard.writeText(link);
    toast.add({
      type: "success",
      title: t("workspace-member:invite.link_copied"),
    });
  };

  const handleCancelWorkspaceInvitation = async (invitationId: string) => {
    const confirmed = await alertDialog({
      title: t("workspace-member:invite.title"),
      description: t("workspace-member:delete.description"),
      cancelText: t("action.cancel"),
      confirmText: t("action.confirm"),
    });
    if (!confirmed) return;

    await workspaceInvitationCancel({ variables: { id: invitationId } });
    await refreshAfterMutation(refetch, { retryInPage: true });
  };

  return (
    <Page
      variant="full"
      title={t("workspace-member:title")}
      description={t("workspace-member:description")}
      primaryAction={
        canCreateWorkspaceInvitation
          ? {
              render: (
                <Link
                  to="/workspaces/$workspaceSlug/members/invite"
                  params={{ workspaceSlug }}
                />
              ),
              label: t("workspace-member:invite.button"),
            }
          : undefined
      }
      secondaryActions={
        canCreateWorkspaceServiceAccount
          ? [
              {
                label: t("action.create"),
                render: (
                  <Link
                    to="/workspaces/$workspaceSlug/members/create-service-account"
                    params={{ workspaceSlug }}
                  />
                ),
              },
            ]
          : undefined
      }
    >
      <PageLayout>
        <PageLayoutSection>
          <Card>
            <CardContent>
              <div className="space-y-4">
                <DataFilter
                  sort={sort}
                  filters={filters}
                  value={{
                    orderBy: search.orderBy,
                    filter: filterValues,
                    query,
                  }}
                  onChange={(value) => {
                    navigate({
                      to: location.pathname,
                      search: getListSearch(workspaceMemberSearchSchema, value),
                    });
                  }}
                  search={{
                    placeholder: t(
                      "workspace-member:filter.search.placeholder",
                    ),
                  }}
                />

                {error && <ListReadError error={error} retry={refetch} />}
                <DataTable
                  data={members}
                  empty={error ? false : loading ? <QueryLoading /> : undefined}
                  locale={i18n.resolvedLanguage}
                  columns={membersColumnHelper.columns([
                    membersColumnHelper.column("name", {
                      listSlot: "primary",
                      header: t("common:field.person_name"),
                      render: (props, { row }) => {
                        const member = row.original;
                        return (
                          <div
                            {...props}
                            className={twMerge(
                              "flex flex-col",
                              !canEditWorkspaceMember(member) &&
                                "pointer-events-none opacity-50",
                            )}
                          >
                            {canEditWorkspaceMember(member) ? (
                              <Link
                                {...detail(row.original.id)}
                                className="font-medium hover:underline"
                                onClick={(event) => event.stopPropagation()}
                              >
                                {member.name ?? member.id}
                              </Link>
                            ) : (
                              (member.name ?? member.id)
                            )}
                            {member.type === WorkspaceMemberType.USER && (
                              <span className="text-muted-foreground text-xs">
                                {truncateEmail(member.email ?? "") ?? "-"}
                              </span>
                            )}
                          </div>
                        );
                      },
                    }),
                    membersColumnHelper.column("type", {
                      listSlot: "inline",
                      header: t("workspace-member:table.type"),
                      render: (props, { row }) => (
                        <Badge {...props} color={undefined} variant="outline">
                          {row.original.type ===
                          WorkspaceMemberType.SERVICE_ACCOUNT
                            ? t("workspace-member:type.service_account")
                            : t("workspace-member:type.user")}
                        </Badge>
                      ),
                    }),
                    membersColumnHelper.column("roles", {
                      header: t("common:field.role"),
                      render: (props, { row }) => {
                        if (!row.original.roles.length)
                          return <span {...props}>-</span>;
                        return (
                          <Badge {...props} color={undefined} variant="outline">
                            {getRolesLabel(row.original.roles)}
                          </Badge>
                        );
                      },
                    }),
                    membersColumnHelper.column("status", {
                      listSlot: "inline",
                      header: t("common:field.status"),
                      render: (props, { row }) => {
                        const status = row.original.status;

                        const statusColorMap: Record<
                          WorkspaceMemberStatus,
                          "green" | "yellow" | "red" | "gray"
                        > = {
                          [WorkspaceMemberStatus.ACTIVE]: "green",
                          [WorkspaceMemberStatus.DISABLED]: "gray",
                        };

                        const color = status ? statusColorMap[status] : "green";

                        return (
                          <Badge {...props} color={color}>
                            {getStatusLabel(status)}
                          </Badge>
                        );
                      },
                    }),
                    membersColumnHelper.column("createdAt", {
                      header: joined,
                      type: "date",
                    }),
                  ])}
                  onRowClick={(row) => {
                    if (canEditWorkspaceMember(row.original))
                      void navigate(detail(row.original.id));
                  }}
                  pagination={{
                    hasPreviousPage: pageInfo?.hasPreviousPage,
                    hasNextPage: pageInfo?.hasNextPage,
                    onPreviousPage: () => {
                      navigate({
                        to: location.pathname,
                        search: getPreviousSearch(search, pageInfo),
                      });
                    },
                    onNextPage: () => {
                      navigate({
                        to: location.pathname,
                        search: getNextSearch(search, pageInfo),
                      });
                    },
                  }}
                />
              </div>
            </CardContent>
          </Card>
        </PageLayoutSection>

        {pendingWorkspaceInvitations.length > 0 ||
        invitationPage.after ||
        invitationPage.before ? (
          <PageLayoutSection>
            <Card>
              <CardHeader>
                <CardTitle>{t("workspace-member:invite.title")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {pendingWorkspaceInvitations.map((invitation) => (
                    <li
                      className="flex flex-col gap-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                      key={invitation.id}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {invitation.email}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {getRolesLabel(invitation.roles)} ·{" "}
                          {dayjs(invitation.expiresAt).format(
                            "YYYY-MM-DD HH:mm",
                          )}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleCopyWorkspaceInvitation(invitation.id)
                          }
                        >
                          {t("workspace-member:invite.copy_link")}
                        </Button>
                        {canCancelWorkspaceInvitation ? (
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={cancelWorkspaceInvitationLoading}
                            onClick={() =>
                              handleCancelWorkspaceInvitation(invitation.id)
                            }
                          >
                            {t("action.cancel")}
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex justify-center gap-2">
                  <Button
                    variant="outline"
                    disabled={!invitationPageInfo?.hasPreviousPage}
                    onClick={() =>
                      setWorkspaceInvitationPage({
                        last: 20,
                        before: invitationPageInfo?.startCursor ?? undefined,
                      })
                    }
                  >
                    {t("thread-ui:dataTable.previousPage")}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={!invitationPageInfo?.hasNextPage}
                    onClick={() =>
                      setWorkspaceInvitationPage({
                        first: 20,
                        after: invitationPageInfo?.endCursor ?? undefined,
                      })
                    }
                  >
                    {t("thread-ui:dataTable.nextPage")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </PageLayoutSection>
        ) : null}
      </PageLayout>
    </Page>
  );
}
