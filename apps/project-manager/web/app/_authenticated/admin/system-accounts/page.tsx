import { useQuery } from "@apollo/client/react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useListSort } from "@/hooks/use-list-sort.js";
import { graphql } from "@/gql";
import { Page } from "@/components/thread-ui/page";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import {
  DataTable,
  createDataTableColumnHelper,
} from "@/components/thread-ui/data-table";
import { DataFilter } from "@/components/thread-ui/data-filter";
import { Badge } from "@/components/thread-ui/badge";
import { Link } from "@/components/link";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { ListReadError, QueryLoading } from "@/components/query-feedback.js";
import { useAbility } from "@/contexts/ability-context";
import { createAbilitySubject } from "@/lib/ability";
import {
  getListSearch,
  getNextSearch,
  getPreviousSearch,
} from "@/lib/graphql-connection";
import { systemAccountSearchSchema } from "@/schemas/system-account-search-schema";
import { useResourceNavigation } from "@/hooks/use-resource-navigation";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context";

const LIST = graphql(`
  query managedSystemAccounts(
    $first: Int
    $last: Int
    $after: String
    $before: String
    $query: String
    $filter: SystemAccountFilter
    $orderBy: SystemAccountOrder
  ) {
    systemAccounts(
      first: $first
      last: $last
      after: $after
      before: $before
      query: $query
      filter: $filter
      orderBy: $orderBy
    ) {
      edges {
        node {
          id
          name
          enabled
          permissions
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
export const Route = createFileRoute("/_authenticated/admin/system-accounts/")({
  component: Accounts,
  validateSearch: systemAccountSearchSchema,
});
function Accounts() {
  const sort = useListSort();
  const { t, i18n } = useTranslation();
  const search = Route.useSearch();
  const navigate = useNavigate();
  function detail(id: string) {
    return {
      to: "/admin/system-accounts/$systemAccountId" as const,
      params: { systemAccountId: id },
    };
  }
  const ability = useAbility();
  const user = useAuthUserContext();
  useResourceNavigation({
    key: [user.id, "admin", "system-accounts"],
    searchSchema: systemAccountSearchSchema,
    search,
  });
  const { data, loading, error, refetch } = useQuery(LIST, {
    variables: search,
    fetchPolicy: "network-only",
  });
  const rows = data?.systemAccounts.edges.map(({ node }) => node) ?? [];
  const columns = createDataTableColumnHelper<(typeof rows)[number]>();
  return (
    <Page
      title={t("admin:system_accounts.title")}
      description={t("admin:system_accounts.description")}
      primaryAction={
        ability.can("write", "SystemAccount")
          ? {
              label: t("action.create"),
              render: <Link to="/admin/system-accounts/create" />,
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
                  loading={loading}
                  filters={[
                    {
                      label: t("common:field.name"),
                      field: "name",
                      type: "input",
                      maxLength: 255,
                      operators: ["$eq", "$ne"],
                      defaultOperator: "$eq",
                    },
                  ]}
                  value={{
                    orderBy: search.orderBy,
                    query: search.query ?? "",
                    filter: search.filter ?? {},
                  }}
                  search={{ placeholder: t("admin:system_accounts.search") }}
                  onChange={(value) => {
                    void navigate({
                      to: "/admin/system-accounts",
                      search: getListSearch(systemAccountSearchSchema, value),
                    });
                  }}
                />
                {error && <ListReadError error={error} retry={refetch} />}
                <DataTable
                  empty={error ? false : loading ? <QueryLoading /> : undefined}
                  locale={i18n.resolvedLanguage}
                  data={rows}
                  columns={columns.columns([
                    columns.column("name", {
                      listSlot: "primary",
                      header: t("common:field.name"),
                      render: (props, { row }) => (
                        <span {...props}>
                          {ability.can(
                            "read",
                            createAbilitySubject("SystemAccount", row.original),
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
                        </span>
                      ),
                    }),
                    columns.column("enabled", {
                      listSlot: "inline",
                      header: t("common:field.status"),
                      render: (props, { row }) => (
                        <Badge
                          {...props}
                          color={row.original.enabled ? "green" : "gray"}
                        >
                          {t(
                            row.original.enabled
                              ? "admin:system_accounts.enabled"
                              : "admin:system_accounts.disabled",
                          )}
                        </Badge>
                      ),
                    }),
                    columns.column("createdAt", {
                      header: t("common:field.created_at"),
                      type: "date",
                    }),
                  ])}
                  onRowClick={(row) => {
                    if (
                      ability.can(
                        "read",
                        createAbilitySubject("SystemAccount", row.original),
                      )
                    )
                      void navigate(detail(row.original.id));
                  }}
                  pagination={{
                    hasPreviousPage:
                      data?.systemAccounts.pageInfo.hasPreviousPage,
                    hasNextPage: data?.systemAccounts.pageInfo.hasNextPage,
                    onPreviousPage: () =>
                      navigate({
                        to: "/admin/system-accounts",
                        search: getPreviousSearch(
                          search,
                          data?.systemAccounts.pageInfo,
                        ),
                      }),
                    onNextPage: () =>
                      navigate({
                        to: "/admin/system-accounts",
                        search: getNextSearch(
                          search,
                          data?.systemAccounts.pageInfo,
                        ),
                      }),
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
