import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { Select } from "@/components/thread-ui/select";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { formValue, workspaceRequest } from "../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";
import { CycleSelect } from "../../cycles/cycle-select";
import { usePriorityOptions } from "../../hooks/use-priority-options";

export interface IssueFilterState {
  statusId: string | null;
  priority: string | null;
  assignee: string | null;
  cycle: string | null;
  project: string | null;
  label: string | null;
}

const membersQuery = graphql(`
  query IssueFilterMembers($after: String, $filter: WorkspaceMemberFilter) {
    selectedWorkspace {
      id
      members(first: 30, after: $after, filter: $filter) {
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
  }
`);

const projectsQuery = graphql(`
  query IssueFilterProjects($after: String) {
    projects(first: 30, after: $after) {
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

const issueLabelsQuery = graphql(`
  query IssueFilterLabels($after: String) {
    issueLabels(first: 30, after: $after) {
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

export function IssueListFilters({
  search,
  filters,
  statusOptions,
  onSearch,
  onFiltersChange,
  onClear,
}: {
  search: string;
  filters: IssueFilterState;
  statusOptions: Array<{ value: string; label: string }>;
  onSearch: (search: string) => void;
  onFiltersChange: (next: IssueFilterState) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation(["issue", "project"]);
  const priority = usePriorityOptions();
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const request = workspaceRequest(workspace.slug);

  const canReadMembers = ability.can("read", "WorkspaceMember");
  const canReadProjects = ability.can("read", "Project");
  const canReadLabels = ability.can("read", "IssueLabel");

  const [membersLoadFailed, setMembersLoadFailed] = useState(false);
  const [projectsLoadFailed, setProjectsLoadFailed] = useState(false);
  const [labelsLoadFailed, setLabelsLoadFailed] = useState(false);

  const membersQueryResult = useQuery(membersQuery, {
    variables: { filter: { type: { $eq: "USER" }, status: { $eq: "ACTIVE" } } },
    context: request,
    fetchPolicy: "no-cache",
    skip: !canReadMembers,
  });
  const projectsQueryResult = useQuery(projectsQuery, {
    context: request,
    fetchPolicy: "no-cache",
    skip: !canReadProjects,
  });
  const issueLabelsQueryResult = useQuery(issueLabelsQuery, {
    context: request,
    fetchPolicy: "no-cache",
    skip: !canReadLabels,
  });

  const membersPage = membersQueryResult.data?.selectedWorkspace?.members;
  const nextMembersCursor = membersPage?.pageInfo.hasNextPage
    ? membersPage.pageInfo.endCursor
    : null;
  const projectsPage = projectsQueryResult.data?.projects;
  const nextProjectsCursor = projectsPage?.pageInfo.hasNextPage
    ? projectsPage.pageInfo.endCursor
    : null;
  const labelsPage = issueLabelsQueryResult.data?.issueLabels;
  const nextLabelsCursor = labelsPage?.pageInfo.hasNextPage
    ? labelsPage.pageInfo.endCursor
    : null;

  async function loadMoreMembers(after: string) {
    setMembersLoadFailed(false);
    try {
      await membersQueryResult.fetchMore({
        variables: { after },
        updateQuery: (previous, { fetchMoreResult }) => {
          const next = fetchMoreResult.selectedWorkspace;
          if (!next) return previous;
          return {
            selectedWorkspace: {
              ...next,
              members: {
                ...next.members,
                edges: [
                  ...(previous.selectedWorkspace?.members.edges ?? []),
                  ...next.members.edges,
                ],
              },
            },
          };
        },
      });
    } catch {
      setMembersLoadFailed(true);
    }
  }

  async function loadMoreProjects(after: string) {
    setProjectsLoadFailed(false);
    try {
      await projectsQueryResult.fetchMore({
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
      setProjectsLoadFailed(true);
    }
  }

  async function loadMoreLabels(after: string) {
    setLabelsLoadFailed(false);
    try {
      await issueLabelsQueryResult.fetchMore({
        variables: { after },
        updateQuery: (previous, { fetchMoreResult }) => ({
          issueLabels: {
            ...fetchMoreResult.issueLabels,
            edges: [
              ...previous.issueLabels.edges,
              ...fetchMoreResult.issueLabels.edges,
            ],
          },
        }),
      });
    } catch {
      setLabelsLoadFailed(true);
    }
  }

  const hasActiveFilter =
    Boolean(search) ||
    filters.statusId !== null ||
    filters.priority !== null ||
    filters.assignee !== null ||
    filters.cycle !== null ||
    filters.project !== null ||
    filters.label !== null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-3">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            onSearch(
              formValue(new FormData(event.currentTarget), "search").trim(),
            );
          }}
        >
          <Input
            key={search}
            name="search"
            type="search"
            label={t("search_issues")}
            maxLength={240}
            defaultValue={search}
          />
          <Button variant="outline" type="submit">
            {t("search_action")}
          </Button>
        </form>
        <Select<string>
          className="w-auto min-w-40"
          label={t("filter_status")}
          value={filters.statusId ?? "all"}
          items={[{ value: "all", label: t("all_statuses") }, ...statusOptions]}
          onValueChange={(value) => {
            if (value) {
              onFiltersChange({
                ...filters,
                statusId: value === "all" ? null : value,
              });
            }
          }}
        />
        <Select<string>
          className="w-auto min-w-40"
          label={t("filter_priority")}
          value={filters.priority ?? "all"}
          items={[
            { value: "all", label: t("all_priorities") },
            ...priority.options,
          ]}
          onValueChange={(value) => {
            if (value) {
              onFiltersChange({
                ...filters,
                priority: value === "all" ? null : value,
              });
            }
          }}
        />
        {canReadMembers && (
          <>
            <Select<string>
              className="w-auto min-w-40"
              label={t("filter_assignee")}
              value={filters.assignee ?? "all"}
              items={[
                { value: "all", label: t("all_assignees") },
                { value: "unassigned", label: t("unassigned") },
                ...(membersPage?.edges.map(({ node }) => ({
                  value: node.id,
                  label: node.name,
                })) ?? []),
              ]}
              onValueChange={(value) => {
                if (value) {
                  onFiltersChange({
                    ...filters,
                    assignee: value === "all" ? null : value,
                  });
                }
              }}
            />
            {nextMembersCursor && (
              <Button
                size="sm"
                variant="outline"
                disabled={membersQueryResult.loading}
                onClick={() => void loadMoreMembers(nextMembersCursor)}
              >
                {t("load_more_assignees")}
              </Button>
            )}
          </>
        )}
        {ability.can("read", "Cycle") && (
          <CycleSelect
            filter
            value={filters.cycle}
            onChange={(cycle) => onFiltersChange({ ...filters, cycle })}
          />
        )}
        {canReadProjects && (
          <>
            <Select<string>
              className="w-auto min-w-40"
              label={t("filter_project")}
              value={filters.project ?? "all"}
              items={[
                { value: "all", label: t("all_projects") },
                { value: "none", label: t("project:no_project") },
                ...(projectsPage?.edges.map(({ node }) => ({
                  value: node.id,
                  label: node.name,
                })) ?? []),
              ]}
              onValueChange={(value) => {
                if (value) {
                  onFiltersChange({
                    ...filters,
                    project: value === "all" ? null : value,
                  });
                }
              }}
            />
            {nextProjectsCursor && (
              <Button
                size="sm"
                variant="outline"
                disabled={projectsQueryResult.loading}
                onClick={() => void loadMoreProjects(nextProjectsCursor)}
              >
                {t("load_more_projects")}
              </Button>
            )}
          </>
        )}
        {canReadLabels && (
          <>
            <Select<string>
              className="w-auto min-w-40"
              label={t("filter_label")}
              value={filters.label ?? "all"}
              items={[
                { value: "all", label: t("all_labels") },
                { value: "none", label: t("no_label") },
                ...(labelsPage?.edges.map(({ node }) => ({
                  value: node.id,
                  label: node.name,
                })) ?? []),
              ]}
              onValueChange={(value) => {
                if (value) {
                  onFiltersChange({
                    ...filters,
                    label: value === "all" ? null : value,
                  });
                }
              }}
            />
            {nextLabelsCursor && (
              <Button
                size="sm"
                variant="outline"
                disabled={issueLabelsQueryResult.loading}
                onClick={() => void loadMoreLabels(nextLabelsCursor)}
              >
                {t("load_more_labels")}
              </Button>
            )}
          </>
        )}
        {hasActiveFilter && (
          <Button variant="ghost" type="button" onClick={onClear}>
            {t("clear_filters")}
          </Button>
        )}
      </div>
      {(membersLoadFailed || membersQueryResult.error) && (
        <p role="alert">{t("assignees_load_failed")}</p>
      )}
      {(projectsLoadFailed || projectsQueryResult.error) && (
        <p role="alert">{t("projects_load_failed")}</p>
      )}
      {(labelsLoadFailed || issueLabelsQueryResult.error) && (
        <p role="alert">{t("labels_load_failed")}</p>
      )}
    </div>
  );
}
