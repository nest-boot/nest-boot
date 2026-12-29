import { useApolloClient } from "@apollo/client/react";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context.js";
import { workspaceRequest } from "../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import type {
  DataViewCount,
  DataViewOptions,
  DataViewPage,
  DataViewRequest,
} from "@/hooks/use-data-view.js";

export type RequestOptions<V> = {
  variables: V;
  context: ReturnType<typeof workspaceRequest> & {
    queryDeduplication: boolean;
    fetchOptions: { signal: AbortSignal };
  };
  fetchPolicy: "no-cache";
};

export type Connection<Row, Meta = unknown> = {
  edges: Array<{ node: Row }>;
  pageInfo: DataViewPage<Row>["pageInfo"];
  count?: DataViewCount;
  meta?: Meta;
};

export function connectionOptions<V>(
  slug: string,
  signal: AbortSignal,
  variables: V,
): RequestOptions<V> {
  return {
    variables,
    context: {
      ...workspaceRequest(slug),
      queryDeduplication: false,
      fetchOptions: { signal },
    },
    fetchPolicy: "no-cache",
  };
}

export function connectionPage<Row, Meta>({
  edges,
  pageInfo,
  count,
  meta,
}: Connection<Row, Meta>): DataViewPage<Row, Meta> {
  return { data: edges.map(({ node }) => node), pageInfo, count, meta };
}

type Variables = Omit<DataViewRequest, "signal" | "query"> & {
  query: string | null;
};
type Options<Row extends object> = Pick<
  DataViewOptions<Row>,
  "pageSize" | "filters" | "search" | "sort" | "defaultValue" | "requestKey"
> & {
  scopeKey: unknown;
  request: (
    client: ReturnType<typeof useApolloClient>,
    options: RequestOptions<Variables>,
  ) => Promise<Connection<Row> | null | undefined>;
};

/** Local connection for a picker or embedded list. The calling resource owns the GraphQL document and constraints. */
export function useWorkspaceConnection<Row extends object>({
  scopeKey,
  request,
  ...options
}: Options<Row>) {
  const client = useApolloClient();
  const workspace = useSelectedWorkspaceContext();
  const user = useAuthUserContext();
  return {
    ...options,
    scopeKey: [user.id, workspace.id, scopeKey],
    async request({ signal, query, ...variables }: DataViewRequest) {
      const page = await request(
        client,
        connectionOptions(workspace.slug, signal, {
          ...variables,
          query: query.trim() || null,
        }),
      );
      if (!page) throw new Error("Missing GraphQL connection");
      return connectionPage(page);
    },
  };
}
