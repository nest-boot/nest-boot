import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@apollo/client/react";
import {
  createFileRoute,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { zodValidator } from "@tanstack/zod-adapter";
import dayjs from "dayjs";
import { t } from "i18next";
import { useTranslation } from "react-i18next";
import { Check, X } from "lucide-react";
import { isEmpty } from "lodash-es";
import { ListReadError, QueryLoading } from "@/components/query-feedback";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context";
import { workspaceSearchSchema } from "@/schemas/workspace-search-schema";
import { workspacesResourceKey } from "@/lib/resource-keys";
import { useResourceNavigation } from "@/hooks/use-resource-navigation";
import { DataFilter } from "@/components/thread-ui/data-filter";
import { toast } from "@/components/thread-ui/toast";

import { Link } from "@/components/link";
import {
  DataTable,
  createDataTableColumnHelper,
} from "@/components/thread-ui/data-table";
import { Page } from "@/components/thread-ui/page";
import { Button } from "@/components/thread-ui/button";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { graphql } from "@/gql";
import { getNextSearch, getPreviousSearch } from "@/lib/graphql-connection";
import { getRolesLabel } from "@/utils/get-role-label";
import type { DataFilterField } from "@/components/thread-ui/data-filter";

const GET_WORKSPACES_FROM_USER_WORKSPACES_ROUTE = graphql(`
  query getWorkspacesFromUserWorkspacesRoute(
    $after: String
    $before: String
    $first: Int
    $last: Int
    $orderBy: WorkspaceOrder
    $query: String
    $filter: WorkspaceFilter
    $invitationFirst: Int
    $invitationLast: Int
    $invitationAfter: String
    $invitationBefore: String
  ) {
    currentUser {
      workspaces(
        after: $after
        before: $before
        first: $first
        last: $last
        orderBy: $orderBy
        query: $query
        filter: $filter
      ) {
        edges {
          node {
            id
            slug
            name
            createdAt
            updatedAt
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
    currentUser {
      invitations(
        first: $invitationFirst
        last: $invitationLast
        after: $invitationAfter
        before: $invitationBefore
        orderBy: { field: CREATED_AT, direction: DESC }
      ) {
        edges {
          node {
            workspaceId
            id
            roles
            expiresAt
            workspace {
              id
              name
            }
          }
        }
        pageInfo {
          endCursor
          startCursor
          hasNextPage
          hasPreviousPage
        }
      }
    }
  }
`);

const ACCEPT_WORKSPACE_INVITATION_FROM_USER_WORKSPACES_ROUTE = graphql(`
  mutation acceptWorkspaceInvitationFromUserWorkspacesRoute($id: ID!) {
    acceptWorkspaceInvitation(id: $id) {
      id
    }
  }
`);

const REJECT_WORKSPACE_INVITATION_FROM_USER_WORKSPACES_ROUTE = graphql(`
  mutation rejectWorkspaceInvitationFromUserWorkspacesRoute($id: ID!) {
    rejectWorkspaceInvitation(id: $id) {
      id
    }
  }
`);

export const Route = createFileRoute("/_authenticated/user/workspaces/")({
  component: UserWorkspacesComponent,
  beforeLoad: () => ({ title: t("user:workspaces.title") }),
  validateSearch: zodValidator(workspaceSearchSchema),
});

function UserWorkspacesComponent() {
  const { t, i18n } = useTranslation();
  const search = Route.useSearch();
  const currentUser = useAuthUserContext();
  useResourceNavigation({
    key: [currentUser.id, ...workspacesResourceKey],
    searchSchema: workspaceSearchSchema,
    search,
  });
  const navigate = useNavigate();
  const location = useLocation();
  const query = search.query ?? "";
  const filterValues = (search.filter ?? {}) as Record<string, unknown>;
  const [invitationPage, setWorkspaceInvitationPage] = useState<{
    first?: number;
    last?: number;
    after?: string;
    before?: string;
  }>({ first: 20 });
  const [acceptingWorkspaceInvitationId, setAcceptingWorkspaceInvitationId] =
    useState<string | null>(null);
  const [rejectingWorkspaceInvitationId, setRejectingWorkspaceInvitationId] =
    useState<string | null>(null);

  const { data, loading, error, refetch } = useQuery(
    GET_WORKSPACES_FROM_USER_WORKSPACES_ROUTE,
    {
      fetchPolicy: "network-only",
      variables: {
        invitationFirst: invitationPage.first,
        invitationLast: invitationPage.last,
        invitationAfter: invitationPage.after,
        invitationBefore: invitationPage.before,
        ...search,
      },
    },
  );

  const [acceptWorkspaceInvitation] = useMutation(
    ACCEPT_WORKSPACE_INVITATION_FROM_USER_WORKSPACES_ROUTE,
  );
  const [rejectWorkspaceInvitation] = useMutation(
    REJECT_WORKSPACE_INVITATION_FROM_USER_WORKSPACES_ROUTE,
  );

  const handleAcceptWorkspaceInvitation = async (invitationId: string) => {
    setAcceptingWorkspaceInvitationId(invitationId);

    try {
      await acceptWorkspaceInvitation({ variables: { id: invitationId } });
      await refreshAfterMutation(() => refetch(), { retryInPage: true });
      toast.add({
        type: "success",
        title: t("user:workspaces.invitations.toast.accepted"),
      });
    } catch (error) {
      toast.add({
        type: "error",
        title:
          error instanceof Error
            ? error.message
            : t("user:workspaces.invitations.toast.accept_failed"),
      });
    } finally {
      setAcceptingWorkspaceInvitationId(null);
    }
  };

  const handleRejectWorkspaceInvitation = async (invitationId: string) => {
    setRejectingWorkspaceInvitationId(invitationId);

    try {
      await rejectWorkspaceInvitation({ variables: { id: invitationId } });
      await refreshAfterMutation(() => refetch(), { retryInPage: true });
      toast.add({
        type: "success",
        title: t("user:workspaces.invitations.toast.rejected"),
      });
    } catch (error) {
      toast.add({
        type: "error",
        title:
          error instanceof Error
            ? error.message
            : t("user:workspaces.invitations.toast.reject_failed"),
      });
    } finally {
      setRejectingWorkspaceInvitationId(null);
    }
  };

  const workspaces =
    data?.currentUser?.workspaces.edges.map(({ node }) => node) ?? [];
  const invitations =
    data?.currentUser?.invitations.edges.map(({ node }) => node) ?? [];
  const invitationPageInfo = data?.currentUser?.invitations.pageInfo;
  const pageInfo = data?.currentUser?.workspaces.pageInfo;
  const invitationActionPending =
    acceptingWorkspaceInvitationId !== null ||
    rejectingWorkspaceInvitationId !== null;
  const invitationsColumnHelper =
    createDataTableColumnHelper<(typeof invitations)[number]>();
  const workspacesColumnHelper =
    createDataTableColumnHelper<(typeof workspaces)[number]>();
  const filters: Array<DataFilterField> = useMemo(
    () => [
      {
        label: t("user:workspaces.table.name"),
        field: "name",
        type: "input",
        operators: ["$eq", "$ne"],
        defaultOperator: "$eq",
      },
      {
        label: t("user:workspaces.table.created_at"),
        field: "created_at",
        type: "date-picker",
        max: dayjs().toISOString(),
        operators: ["$gte", "$lte"],
        defaultOperator: "$gte",
      },
    ],
    [t],
  );

  return (
    <Page
      title={t("user:workspaces.title")}
      description={t("user:workspaces.description")}
      primaryAction={{
        render: <Link to="/user/workspaces/create" />,
        label: t("action.create"),
      }}
    >
      <PageLayout>
        {invitations.length > 0 ||
        invitationPage.after ||
        invitationPage.before ? (
          <PageLayoutSection>
            <Card>
              <CardHeader>
                <CardTitle>{t("user:workspaces.invitations.title")}</CardTitle>
                <CardDescription>
                  {t("user:workspaces.invitations.description")}
                </CardDescription>
              </CardHeader>

              <CardContent>
                <DataTable
                  locale={i18n.resolvedLanguage}
                  empty={error ? false : loading ? <QueryLoading /> : undefined}
                  columns={invitationsColumnHelper.columns([
                    invitationsColumnHelper.column("workspace.name", {
                      header: t("user:workspaces.invitations.table.workspace"),
                      render: (props, { row }) => (
                        <span {...props} className="font-medium">
                          {row.original.workspace.name}
                        </span>
                      ),
                    }),
                    invitationsColumnHelper.column("roles", {
                      header: t("user:workspaces.invitations.table.role"),
                      render: (props, { row }) => (
                        <span {...props}>
                          {getRolesLabel(row.original.roles)}
                        </span>
                      ),
                    }),
                    invitationsColumnHelper.column("expiresAt", {
                      header: t("user:workspaces.invitations.table.expires_at"),
                      type: "datetime",
                    }),
                    invitationsColumnHelper.column("actions", {
                      field: null,
                      header: "",
                      size: 220,
                      render: (props, { row }) => (
                        <div
                          {...props}
                          className="flex justify-end gap-2"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={invitationActionPending}
                            loading={
                              rejectingWorkspaceInvitationId === row.original.id
                            }
                            onClick={() =>
                              handleRejectWorkspaceInvitation(row.original.id)
                            }
                          >
                            <X />
                            {t("user:workspaces.invitations.reject")}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={invitationActionPending}
                            loading={
                              acceptingWorkspaceInvitationId === row.original.id
                            }
                            onClick={() =>
                              handleAcceptWorkspaceInvitation(row.original.id)
                            }
                          >
                            <Check />
                            {t("user:workspaces.invitations.accept")}
                          </Button>
                        </div>
                      ),
                    }),
                  ])}
                  data={invitations}
                  pagination={{
                    hasPreviousPage: invitationPageInfo?.hasPreviousPage,
                    hasNextPage: invitationPageInfo?.hasNextPage,
                    onPreviousPage: () =>
                      setWorkspaceInvitationPage({
                        last: 20,
                        before: invitationPageInfo?.startCursor ?? undefined,
                      }),
                    onNextPage: () =>
                      setWorkspaceInvitationPage({
                        first: 20,
                        after: invitationPageInfo?.endCursor ?? undefined,
                      }),
                  }}
                />
              </CardContent>
            </Card>
          </PageLayoutSection>
        ) : null}

        <PageLayoutSection>
          <Card>
            <CardContent>
              <div className="space-y-4">
                <DataFilter
                  filters={filters}
                  loading={loading}
                  value={{ filter: filterValues, query }}
                  search={{ placeholder: t("user:workspaces.search") }}
                  onChange={(value) => {
                    navigate({
                      to: "/user/workspaces",
                      search: {
                        query: value.query || undefined,
                        filter: isEmpty(value.filter)
                          ? undefined
                          : value.filter,
                        orderBy: search.orderBy,
                      },
                    });
                  }}
                />
                {error && <ListReadError error={error} retry={refetch} />}
                <DataTable
                  empty={error ? false : loading ? <QueryLoading /> : undefined}
                  locale={i18n.resolvedLanguage}
                  columns={workspacesColumnHelper.columns([
                    workspacesColumnHelper.column("name", {
                      header: t("user:workspaces.table.name"),
                      render: (props, { row }) => (
                        <Link
                          {...props}
                          to="/workspaces/$workspaceSlug"
                          params={{ workspaceSlug: row.original.slug }}
                          onClick={(event) => event.stopPropagation()}
                          className="font-medium"
                        >
                          {row.original.name}
                        </Link>
                      ),
                    }),
                    workspacesColumnHelper.column("createdAt", {
                      header: t("user:workspaces.table.created_at"),
                      type: "date",
                    }),
                    workspacesColumnHelper.column("updatedAt", {
                      header: t("user:workspaces.table.updated_at"),
                      type: "date",
                    }),
                  ])}
                  data={workspaces}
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
                  onRowClick={(row) => {
                    navigate({
                      to: "/workspaces/$workspaceSlug",
                      params: { workspaceSlug: row.original.slug },
                    });
                  }}
                />
              </div>
            </CardContent>
          </Card>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
