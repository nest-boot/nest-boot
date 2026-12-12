import { useMemo } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import dayjs from "dayjs";
import { useTranslation } from "react-i18next";
import { isEmpty } from "lodash";

import { ListReadError, QueryLoading } from "@/components/query-feedback";
import { ApiKeyStatusBadge } from "@/components/api-key-status-badge";
import { Link } from "@/components/link";
import { DataFilter } from "@/components/thread-ui/data-filter";
import {
  DataTable,
  createDataTableColumnHelper,
} from "@/components/thread-ui/data-table";
import { Page } from "@/components/thread-ui/page";
import { Card, CardContent } from "@/components/ui/card";
import { getNextSearch, getPreviousSearch } from "@/lib/graphql-connection";
import type { createAbility } from "@/lib/ability";
import type { PageInfo } from "@/lib/graphql-connection";
import type { ApiKeySearch } from "@/schemas/api-key-search-schema";
import type { DataFilterField } from "@/components/thread-ui/data-filter";
import type { ComponentProps } from "react";
import type {
  SystemApiKeyPermission,
  UserApiKey,
  UserApiKeyPermission,
  WorkspaceApiKeyPermission,
} from "@/gql/graphql";

export type ApiKeyOwnerRow = {
  __typename?: string;
  id: string;
  name: string;
  type?: string;
  workspaceId?: string;
};

export type ApiKeyRow<
  Permission extends
    | UserApiKeyPermission
    | WorkspaceApiKeyPermission
    | SystemApiKeyPermission,
> = Omit<
  Pick<
    UserApiKey,
    | "id"
    | "name"
    | "start"
    | "prefix"
    | "revokedAt"
    | "permissions"
    | "createdAt"
    | "lastUsedAt"
    | "expiresAt"
  >,
  "permissions"
> & {
  permissions: Array<Permission>;
  owner?: ApiKeyOwnerRow | null;
};

interface ApiKeysPageProps<
  Permission extends
    | UserApiKeyPermission
    | WorkspaceApiKeyPermission
    | SystemApiKeyPermission,
> {
  subject: "UserApiKey" | "WorkspaceApiKey" | "SystemApiKey";
  ability: ReturnType<typeof createAbility>;
  title: string;
  description: string;
  search: ApiKeySearch;
  apiKeys: Array<ApiKeyRow<Permission>>;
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
export function ApiKeysPage<
  Permission extends
    | UserApiKeyPermission
    | WorkspaceApiKeyPermission
    | SystemApiKeyPermission,
>({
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
}: ApiKeysPageProps<Permission>) {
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
        label: t("api-key:filter.items.name.label"),
        field: "name",
        type: "input",
        placeholder: t("api-key:filter.items.name.placeholder"),
        operators: ["$fulltext"],
        defaultOperator: "$fulltext",
      },
      {
        label: t("api-key:filter.items.prefix.label"),
        field: "prefix",
        type: "input",
        placeholder: t("api-key:filter.items.prefix.placeholder"),
        operators: ["$eq", "$ne"],
        defaultOperator: "$eq",
      },
      {
        label: t("api-key:filter.items.created_at.label"),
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
      breadcrumbActions={breadcrumbActions}
      title={title}
      description={description}
      primaryAction={{
        disabled: !canCreate,
        onAction: () => navigate({ to: createPath }),
        label: t("action.create"),
      }}
    >
      <Card>
        <CardContent>
          <div className="space-y-4">
            <DataFilter
              filters={filters}
              value={{ filter: filterValues, query }}
              onChange={(value) => {
                navigate({
                  to: location.pathname,
                  search: {
                    ...(value.query ? { query: value.query } : {}),
                    ...(!isEmpty(value.filter) ? { filter: value.filter } : {}),
                  },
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
                  header: t("api-key:table.name"),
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
                          const path = owner ? ownerPath?.(owner) : undefined;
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
                  field: null,
                  header: t("api-key:table.status"),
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
                  header: t("api-key:table.last_used"),
                  type: "datetime",
                  getValue: (row) => row.lastUsedAt ?? t("api-key:never_used"),
                }),
                apiKeysColumnHelper.column("expiresAt", {
                  header: t("api-key:table.expires_at"),
                  type: "date",
                  getValue: (row) =>
                    row.expiresAt ?? t("api-key:never_expires"),
                }),
                apiKeysColumnHelper.column("createdAt", {
                  header: t("api-key:table.created_at"),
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
    </Page>
  );
}
