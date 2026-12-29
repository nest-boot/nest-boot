import { useState } from "react";
import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { graphql } from "@/gql/index.js";
import { PropertySelect } from "@/components/thread-ui/property-list/index.js";
import { workspaceRequest } from "../../components/workspace-form.js";
import { ProjectIcon } from "../../components/workspace-icons.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import type { PropertySelectProps } from "@/components/thread-ui/property-list/index.js";
import type { ReactNode } from "react";

const projectChoicesQuery = graphql(`
  query IssueProjectChoices($after: String, $query: String) {
    projects(first: 30, after: $after, query: $query) {
      edges {
        node {
          id
          name
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

export function IssueProjectSelect({
  project,
  value,
  onChange,
  disabled,
  variant,
  action,
}: {
  project?: { id: string; name: string } | null;
  value: string | null;
  onChange: (value: string | null) => void;
  disabled: boolean;
  variant?: PropertySelectProps["variant"];
  action?: ReactNode;
}) {
  const { t } = useTranslation("project");
  const request = workspaceRequest(useSelectedWorkspaceContext().slug);
  const [query, setQuery] = useState("");
  const [projectLoadFailed, setProjectLoadFailed] = useState(false);
  const projects = useQuery(projectChoicesQuery, {
    context: request,
    variables: { query: query || undefined },
    fetchPolicy: "no-cache",
  });
  const projectPage = projects.data?.projects;
  const projectOptions = [
    ...(query ? [] : [{ value: "none", label: t("project:no_project") }]),
    ...(projectPage?.edges.map(({ node }) => ({
      value: node.id,
      label: node.name,
    })) ?? []),
  ];
  if (
    !query &&
    project &&
    !projectOptions.some(({ value }) => value === project?.id)
  ) {
    projectOptions.push({ value: project.id, label: project.name });
  }

  async function loadMoreProjects(after: string) {
    setProjectLoadFailed(false);
    try {
      await projects.fetchMore({
        variables: { after },
        updateQuery: (previous, { fetchMoreResult }) => ({
          projects: {
            ...fetchMoreResult.projects,
            edges: [
              ...previous.projects.edges,
              ...fetchMoreResult.projects.edges,
            ],
          },
        }),
      });
    } catch {
      setProjectLoadFailed(true);
    }
  }
  const after = projectPage?.pageInfo.hasNextPage
    ? projectPage.pageInfo.endCursor
    : null;
  return (
    <PropertySelect
      icon={<ProjectIcon aria-hidden />}
      emptyValue="none"
      variant={variant}
      action={action}
      label={t("project:field")}
      value={value ?? "none"}
      onValueChange={(value) => onChange(value === "none" ? null : value)}
      disabled={disabled || (variant === "field" && projects.loading)}
      items={projectOptions}
      search={{
        query,
        onQueryChange: setQuery,
        loading: projects.loading,
        error:
          projects.error || projectLoadFailed
            ? t("project:load_failed")
            : undefined,
        loadMore: after ? () => void loadMoreProjects(after) : null,
        loadMoreLabel: t("project:load_more"),
      }}
    />
  );
}
