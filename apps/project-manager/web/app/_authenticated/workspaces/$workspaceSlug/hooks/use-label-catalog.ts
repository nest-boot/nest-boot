import { useQuery } from "@apollo/client/react";
import { useEffect, useState } from "react";
import { workspaceRequest } from "../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import type { TypedDocumentNode } from "@apollo/client";
import type { WorkspaceIssueLabelsQuery } from "@/gql/graphql.js";

type CatalogLabel =
  WorkspaceIssueLabelsQuery["labels"]["edges"][number]["node"];
type Metadata = "description" | "createdAt";
export type Label = Omit<CatalogLabel, Metadata> &
  Partial<Pick<CatalogLabel, Metadata>>;
export type CatalogDocument = TypedDocumentNode<
  {
    labels: {
      edges: Array<{ node: Label }>;
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
    };
  },
  { after?: string | null; filter?: Record<string, unknown> }
>;

// A child and its group can be on different pages, as can mutually exclusive siblings.
export function useLabelCatalog(
  document: CatalogDocument,
  skip = false,
  filter?: Record<string, unknown>,
) {
  const { slug } = useSelectedWorkspaceContext();
  const { data, loading, error, refetch, fetchMore } = useQuery(document, {
    context: workspaceRequest(slug),
    fetchPolicy: "no-cache",
    variables: { after: null, filter },
    skip,
  });
  const [failure, setFailure] = useState<Error>();
  const page = data?.labels.pageInfo;
  const after = page?.hasNextPage ? page.endCursor : null;
  useEffect(() => {
    if (skip || !after || loading || error || failure) return;
    void fetchMore({
      variables: { after },
      updateQuery: (previous, { fetchMoreResult }) => ({
        labels: {
          ...fetchMoreResult.labels,
          edges: [...previous.labels.edges, ...fetchMoreResult.labels.edges],
        },
      }),
    }).catch(setFailure);
  }, [after, loading, error, failure, fetchMore, skip]);
  const labels = skip ? [] : (data?.labels.edges.map(({ node }) => node) ?? []);
  return {
    labels,
    groups: labels.filter((l) => l.isGroup),
    loading: loading || Boolean(after && !failure && !error),
    error: error ?? failure,
    refetch: () => {
      setFailure(undefined);
      return refetch({ after: null });
    },
  };
}
