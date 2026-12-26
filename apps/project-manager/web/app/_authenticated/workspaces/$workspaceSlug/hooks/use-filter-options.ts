import { useApolloClient } from "@apollo/client/react";
import { graphql } from "@/gql/index.js";
import { workspaceRequest } from "../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import type { TypedDocumentNode } from "@apollo/client";
import type { DataFilterSelectOption } from "@/components/thread-ui/data-filter/index.js";

export const memberOption = graphql(`
  query FilterMember($id: ID!) {
    item: workspaceMember(id: $id) {
      id
      name
    }
  }
`);
export const projectOption = graphql(`
  query FilterProject($id: ID!) {
    item: project(id: $id) {
      id
      name
    }
  }
`);
export const issueLabelOption = graphql(`
  query FilterIssueLabel($id: ID!) {
    item: issueLabel(id: $id) {
      id
      name
    }
  }
`);
export const projectLabelOption = graphql(`
  query FilterProjectLabel($id: ID!) {
    item: projectLabel(id: $id) {
      id
      name
    }
  }
`);
export const cycleOption = graphql(`
  query FilterCycle($id: ID!) {
    item: cycle(id: $id) {
      id
      name
      number
      startDate
    }
  }
`);

export function namedOption(node: { id: string; name: string }) {
  return { value: node.id, label: node.name };
}

/** Restore selected labels when the option is outside the currently loaded pages. */
export function useFilterOptions() {
  const client = useApolloClient();
  const { slug } = useSelectedWorkspaceContext();
  return function options<T>(
    items: Array<T> | undefined,
    query: TypedDocumentNode<{ item?: T | null }, { id: string }>,
    format: (node: T) => DataFilterSelectOption,
  ) {
    const available = items?.map(format) ?? [];
    return {
      options: available,
      resolveSelectedOptions: async (values: Array<string>) => {
        const missing = values.filter(
          (value) => !available.some((option) => option.value === value),
        );
        const selected = await Promise.all(
          missing.map(async (id) => {
            const { data } = await client.query({
              query,
              variables: { id },
              context: workspaceRequest(slug),
              fetchPolicy: "no-cache",
              errorPolicy: "ignore",
            });
            return data?.item ? [format(data.item)] : [];
          }),
        );
        return selected.flat();
      },
    };
  };
}
