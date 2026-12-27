import { useMemo } from "react";
import { useQuery } from "@apollo/client/react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import dayjs from "dayjs";
import { t } from "i18next";
import { useTranslation } from "react-i18next";
import { useListSort } from "@/hooks/use-list-sort.js";

import { ListReadError, QueryLoading } from "@/components/query-feedback";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context";
import { adminUserSearchSchema } from "@/schemas/admin-user-search-schema";
import { adminUsersResourceKey } from "@/lib/resource-keys";
import { useResourceNavigation } from "@/hooks/use-resource-navigation";
import { DataFilter } from "@/components/thread-ui/data-filter";
import { Link } from "@/components/link";
import { useAbility } from "@/contexts/ability-context";

import { createAbilitySubject } from "@/lib/ability";
import { Badge } from "@/components/thread-ui/badge";
import {
  DataTable,
  createDataTableColumnHelper,
} from "@/components/thread-ui/data-table";
import { Page } from "@/components/thread-ui/page";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import { graphql } from "@/gql";
import {
  getListSearch,
  getNextSearch,
  getPreviousSearch,
} from "@/lib/graphql-connection";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import type { DataFilterField } from "@/components/thread-ui/data-filter";

const GET_USERS_FROM_USERS_ROUTE = graphql(`
  query getUsersFromUsersRoute(
    $first: Int
    $last: Int
    $after: String
    $before: String
    $filter: UserFilter
    $query: String
    $orderBy: UserOrder
  ) {
    users(
      first: $first
      last: $last
      after: $after
      before: $before
      filter: $filter
      query: $query
      orderBy: $orderBy
    ) {
      edges {
        node {
          id
          name
          email
          emailVerified
          banned
          createdAt
        }
      }
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
    }
  }
`);

export const Route = createFileRoute("/_authenticated/admin/users/")({
  component: AdminUsersPage,
  beforeLoad: () => ({ title: t("admin:users.title") }),
  validateSearch: adminUserSearchSchema,
});

function AdminUsersPage() {
  const sort = useListSort();
  const { t, i18n } = useTranslation();
  const search = Route.useSearch();
  const currentUser = useAuthUserContext();
  useResourceNavigation({
    key: [currentUser.id, ...adminUsersResourceKey],
    searchSchema: adminUserSearchSchema,
    search,
  });
  const navigate = useNavigate();
  function detail(id: string) {
    return { to: "/admin/users/$userId" as const, params: { userId: id } };
  }
  const ability = useAbility();
  const query = search.query ?? "";
  const filterValues = (search.filter ?? {}) as Record<string, unknown>;
  const { data, loading, error, refetch } = useQuery(
    GET_USERS_FROM_USERS_ROUTE,
    {
      fetchPolicy: "network-only",
      variables: search,
    },
  );
  const users = data?.users.edges.map(({ node }) => node) ?? [];
  const canCreate = ability.can("create", "User");
  const usersColumnHelper =
    createDataTableColumnHelper<(typeof users)[number]>();
  const filters: Array<DataFilterField> = useMemo(
    () => [
      {
        label: t("common:field.name"),
        field: "name",
        type: "input",
        maxLength: 255,
        operators: ["$eq", "$ne"],
        defaultOperator: "$eq",
      },
      {
        label: t("common:field.email"),
        field: "email",
        type: "input",
        maxLength: 255,
        operators: ["$eq", "$ne"],
        defaultOperator: "$eq",
      },
      {
        label: t("common:field.created_at"),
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
      variant="full"
      title={t("admin:users.title")}
      description={t("admin:users.description")}
      primaryAction={
        canCreate
          ? {
              render: <Link to="/admin/users/create" />,
              label: t("action.create"),
            }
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
                  loading={loading}
                  value={{
                    orderBy: search.orderBy,
                    filter: filterValues,
                    query,
                  }}
                  search={{ placeholder: t("admin:users.search") }}
                  onChange={(value) => {
                    navigate({
                      to: "/admin/users",
                      search: getListSearch(adminUserSearchSchema, value),
                    });
                  }}
                />

                {error && <ListReadError error={error} retry={refetch} />}
                <DataTable
                  empty={error ? false : loading ? <QueryLoading /> : undefined}
                  locale={i18n.resolvedLanguage}
                  data={users}
                  columns={usersColumnHelper.columns([
                    usersColumnHelper.column("name", {
                      listSlot: "primary",
                      header: t("common:field.name"),
                      render: (props, { row }) => (
                        <div {...props}>
                          {ability.can(
                            "read",
                            createAbilitySubject("User", row.original),
                          ) ? (
                            <Link
                              {...detail(row.original.id)}
                              className="font-medium hover:underline"
                              onClick={(event) => event.stopPropagation()}
                            >
                              {row.original.name}
                            </Link>
                          ) : (
                            row.original.name
                          )}
                          <p className="text-muted-foreground text-xs">
                            {row.original.email}
                          </p>
                        </div>
                      ),
                    }),
                    usersColumnHelper.column("emailVerified", {
                      header: t("common:field.email"),
                      render: (props, { row }) => (
                        <Badge
                          {...props}
                          color={row.original.emailVerified ? "green" : "gray"}
                        >
                          {t(
                            row.original.emailVerified
                              ? "admin:users.verified"
                              : "admin:users.unverified",
                          )}
                        </Badge>
                      ),
                    }),
                    usersColumnHelper.column("banned", {
                      listSlot: "inline",
                      header: t("common:field.status"),
                      render: (props, { row }) => (
                        <Badge
                          {...props}
                          color={row.original.banned ? "red" : "green"}
                        >
                          {t(
                            row.original.banned
                              ? "admin:users.banned"
                              : "admin:users.active",
                          )}
                        </Badge>
                      ),
                    }),
                    usersColumnHelper.column("createdAt", {
                      header: t("common:field.created_at"),
                      type: "date",
                    }),
                  ])}
                  onRowClick={(row) => {
                    if (
                      ability.can(
                        "read",
                        createAbilitySubject("User", row.original),
                      )
                    )
                      void navigate(detail(row.original.id));
                  }}
                  pagination={{
                    hasPreviousPage:
                      data?.users.pageInfo.hasPreviousPage ?? false,
                    hasNextPage: data?.users.pageInfo.hasNextPage ?? false,
                    onPreviousPage: () =>
                      navigate({
                        to: "/admin/users",
                        search: getPreviousSearch(search, data?.users.pageInfo),
                      }),
                    onNextPage: () =>
                      navigate({
                        to: "/admin/users",
                        search: getNextSearch(search, data?.users.pageInfo),
                      }),
                  }}
                />
                {loading ? (
                  <p className="text-muted-foreground mt-3 text-sm">
                    {t("admin:users.loading")}
                  </p>
                ) : null}
              </div>
            </CardContent>
          </Card>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
