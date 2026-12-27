import { useMemo } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import dayjs from "dayjs";
import { useTranslation } from "react-i18next";
import { useListSort } from "@/hooks/use-list-sort.js";

import { ListReadError, QueryLoading } from "@/components/query-feedback";
import { ApiKeyStatusBadge } from "@/components/api-key-status-badge";
import { Link } from "@/components/link";
import { DataFilter } from "@/components/thread-ui/data-filter";
import {
  DataTable,
  createDataTableColumnHelper,
} from "@/components/thread-ui/data-table";
import { Page } from "@/components/thread-ui/page";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import {
  getListSearch,
  getNextSearch,
  getPreviousSearch,
} from "@/lib/graphql-connection";
import { apiKeySearchSchema } from "@/schemas/api-key-search-schema";
import type { ApiKeySearch } from "@/schemas/api-key-search-schema";
import type { PageInfo } from "@/lib/graphql-connection";
import type { createAbility } from "@/lib/ability";
import type { DataFilterField } from "@/components/thread-ui/data-filter";
import type { ComponentProps } from "react";
import type { GetUserApiKeysQuery } from "@/gql/graphql";

export type ApiKeyOwnerRow = {
  __typename?: string;
  id: string;
  name: string;
  type?: string;
  workspaceId?: string;
};

export type UserApiKeyRow = NonNullable<
  GetUserApiKeysQuery["currentUser"]
>["apiKeys"]["edges"][number]["node"];

export type ApiKeyRow = UserApiKeyRow & {
  owner?: ApiKeyOwnerRow | null;
};

interface ApiKeysPageProps {
  subject: "UserApiKey" | "WorkspaceApiKey" | "SystemApiKey";
  ability: ReturnType<typeof createAbility>;
  title: string;
  description: string;
  search: ApiKeySearch;
  apiKeys: Array<ApiKeyRow>;
  pageInfo?: PageInfo;
  queryState?: {
    loading: boolean;
    error?: Error;
    refetch: () => Promise<unknown>;
  };
  createPath: string;
  breadcrumbActions?: ComponentProps<typeof Page>["breadcrumbActions"];
  canCreate?: boolean;
  showOwner?: boolean;
  ownerPath?: (owner: ApiKeyOwnerRow) => string | undefined;
  detailPath: (id: string) => string;
}

/** Shared API-key management UI; routes supply authorization and data. */
export function ApiKeysPage({
  subject,
  ability,
  title,
  description,
  search,
  apiKeys,
  pageInfo,
  queryState,
  createPath,
  breadcrumbActions,
  canCreate: allowCreate,
  showOwner = false,
  ownerPath,
  detailPath,
}: ApiKeysPageProps) {
  const sort = useListSort(["CREATED_AT", "LAST_USED_AT", "REVOKED_AT", "ID"]);
  const { t, i18n } = useTranslation();
  const apiKeysColumnHelper =
    createDataTableColumnHelper<(typeof apiKeys)[number]>();
  const canCreate = allowCreate ?? ability.can("write", subject);
  const navigate = useNavigate();
  const location = useLocation();

  const query = search?.query ?? "";
  const filterValues = (search?.filter ?? {}) as Record<string, unknown>;

  const filters: Array<DataFilterField> = useMemo(() => {
    return [
      {
        label: t("common:field.name"),
        field: "name",
        type: "input",
        maxLength: 255,
        placeholder: t("api-key:filter.items.name.placeholder"),
        operators: ["$fulltext"],
        defaultOperator: "$fulltext",
      },
      {
        label: t("api-key:filter.items.prefix.label"),
        field: "prefix",
        type: "input",
        maxLength: 255,
        placeholder: t("api-key:filter.items.prefix.placeholder"),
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
    ];
  }, [t]);

  return (
    <Page
      variant="full"
      breadcrumbActions={breadcrumbActions}
      title={title}
      description={description}
      primaryAction={{
        disabled: !canCreate,
        onAction: () => navigate({ to: createPath }),
        label: t("action.create"),
      }}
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
                      search: getListSearch(apiKeySearchSchema, value),
                    });
                  }}
                  search={{
                    placeholder: t("api-key:filter.search.placeholder"),
                  }}
                />

                {queryState?.error && (
                  <ListReadError
                    error={queryState.error}
                    retry={queryState.refetch}
                  />
                )}
                <DataTable
                  empty={
                    queryState?.error ? (
                      false
                    ) : queryState?.loading ? (
                      <QueryLoading />
                    ) : undefined
                  }
                  locale={i18n.resolvedLanguage}
                  columns={apiKeysColumnHelper.columns([
                    apiKeysColumnHelper.column("name", {
                      listSlot: "primary",
                      header: t("common:field.name"),
                      render: (props, { row }) => {
                        const apiKey = row.original;

                        return (
                          <Link
                            {...props}
                            to={detailPath(apiKey.id)}
                            onClick={(event) => event.stopPropagation()}
                            className="font-medium"
                          >
                            {apiKey.name}
                          </Link>
                        );
                      },
                    }),
                    ...(showOwner
                      ? [
                          apiKeysColumnHelper.column("owner", {
                            header: t("api-key:form.owner.label"),
                            render: (props, { row }) => {
                              const owner = row.original.owner;
                              const path = owner
                                ? ownerPath?.(owner)
                                : undefined;
                              return owner && path ? (
                                <Link
                                  {...props}
                                  to={path}
                                  onClick={(event) => event.stopPropagation()}
                                >
                                  {owner.name}
                                </Link>
                              ) : (
                                <span {...props}>{owner?.name ?? "—"}</span>
                              );
                            },
                          }),
                        ]
                      : []),
                    apiKeysColumnHelper.column("status", {
                      listSlot: "inline",
                      field: null,
                      header: t("common:field.status"),
                      size: 80,
                      render: (props, { row }) => (
                        <ApiKeyStatusBadge {...props} apiKey={row.original} />
                      ),
                    }),
                    apiKeysColumnHelper.column("start", {
                      header: t("api-key:table.key_start"),
                      size: 100,
                      getValue: (row) => {
                        const keyStart = row.start || row.prefix;
                        return keyStart ? `${keyStart}...` : "—";
                      },
                      render: (props, { getValue }) => (
                        <code {...props} className="text-xs">
                          {getValue()}
                        </code>
                      ),
                    }),
                    apiKeysColumnHelper.column("lastUsedAt", {
                      header: t("common:field.last_used_at"),
                      type: "datetime",
                      getValue: (row) =>
                        row.lastUsedAt ?? t("api-key:never_used"),
                    }),
                    apiKeysColumnHelper.column("expiresAt", {
                      header: t("common:field.expires_at"),
                      type: "date",
                      getValue: (row) =>
                        row.expiresAt ?? t("api-key:never_expires"),
                    }),
                    apiKeysColumnHelper.column("createdAt", {
                      header: t("common:field.created_at"),
                      type: "date",
                    }),
                  ])}
                  data={apiKeys}
                  onRowClick={(row) =>
                    navigate({ to: detailPath(row.original.id) })
                  }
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
      </PageLayout>
    </Page>
  );
}
