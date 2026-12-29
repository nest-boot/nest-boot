import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";

import {
  cycleOption,
  issueLabelOption,
  memberOption,
  namedOption,
  projectOption,
  useFilterOptions,
} from "../../hooks/use-filter-options.js";
import { workspaceRequest } from "../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { useCycleOptions } from "../../cycles/use-cycle-options.js";
import {
  unsetPriority,
  usePriorityOptions,
} from "../../hooks/use-priority-options.js";
import type {
  DataFilterField,
  DataFilterSelectOption,
} from "@/components/thread-ui/data-filter/index.js";

function select(
  field: string,
  label: string,
  choices: Pick<
    Extract<DataFilterField, { type: "select" }>,
    "options" | "resolveSelectedOptions"
  >,
): DataFilterField {
  return { field, label, type: "select", ...choices, operators: ["$in"] };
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
          isGroup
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

export function useIssueCoreFilters(
  statusOptions?: Array<DataFilterSelectOption>,
) {
  const { t } = useTranslation("issue");
  const options = useFilterOptions();
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const request = workspaceRequest(workspace.slug);
  const priority = usePriorityOptions();
  const canReadMembers = ability.can("read", "WorkspaceMember");
  const [membersLoadFailed, setMembersLoadFailed] = useState(false);
  const membersQueryResult = useQuery(membersQuery, {
    variables: { filter: { type: { $eq: "USER" }, status: { $eq: "ACTIVE" } } },
    context: request,
    fetchPolicy: "no-cache",
    skip: !canReadMembers,
  });
  const membersPage = membersQueryResult.data?.selectedWorkspace?.members;
  const nextMembersCursor = membersPage?.pageInfo.hasNextPage
    ? membersPage.pageInfo.endCursor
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

  const fields = [
    ...(statusOptions
      ? [
          select("status_id", t("common:field.status"), {
            options: statusOptions,
          }),
        ]
      : []),
    select("priority", priority.label, {
      options: priority.options.filter(
        (option) => option.value !== unsetPriority,
      ),
    }),
  ];
  if (canReadMembers)
    fields.push(
      select(
        "assignee_id",
        t("assignee"),
        options(
          membersPage?.edges.map(({ node }) => node),
          memberOption,
          namedOption,
        ),
      ),
    );
  return {
    filters: fields,
    search: { placeholder: t("list.search"), maxLength: 240 },
    feedback: (
      <>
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
        {(membersLoadFailed || membersQueryResult.error) && (
          <p role="alert">{t("assignees_load_failed")}</p>
        )}
      </>
    ),
  };
}

export function useIssueListFilters(
  statusOptions: Array<DataFilterSelectOption>,
) {
  const { t } = useTranslation(["issue", "project", "cycle", "label"]);
  const cycles = useCycleOptions();
  const options = useFilterOptions();
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const request = workspaceRequest(workspace.slug);

  const canReadProjects = ability.can("read", "Project");
  const canReadLabels = ability.can("read", "IssueLabel");

  const [projectsLoadFailed, setProjectsLoadFailed] = useState(false);
  const [labelsLoadFailed, setLabelsLoadFailed] = useState(false);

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

  const projectsPage = projectsQueryResult.data?.projects;
  const nextProjectsCursor = projectsPage?.pageInfo.hasNextPage
    ? projectsPage.pageInfo.endCursor
    : null;
  const labelsPage = issueLabelsQueryResult.data?.issueLabels;
  const nextLabelsCursor = labelsPage?.pageInfo.hasNextPage
    ? labelsPage.pageInfo.endCursor
    : null;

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

  const core = useIssueCoreFilters(statusOptions);
  const fields = [...core.filters];
  if (cycles.periods.length)
    fields.push(
      select(
        "cycle_id",
        t("cycle:field"),
        options(cycles.periods, cycleOption, cycles.option),
      ),
    );
  if (canReadProjects)
    fields.push(
      select(
        "project_id",
        t("project:field"),
        options(
          projectsPage?.edges.map(({ node }) => node),
          projectOption,
          namedOption,
        ),
      ),
    );
  if (canReadLabels)
    fields.push(
      select(
        "label_id",
        t("label:field"),
        options(
          labelsPage?.edges
            .map(({ node }) => node)
            .filter((node) => !node.isGroup),
          issueLabelOption,
          namedOption,
        ),
      ),
      select(
        "label_group_id",
        t("label:group"),
        options(
          labelsPage?.edges
            .map(({ node }) => node)
            .filter((node) => node.isGroup),
          issueLabelOption,
          namedOption,
        ),
      ),
    );
  return {
    filters: fields,
    search: core.search,
    feedback: (
      <>
        {" "}
        <div className="flex flex-wrap gap-2 empty:hidden">
          {core.feedback}
          {nextProjectsCursor && (
            <Button
              size="sm"
              variant="outline"
              disabled={projectsQueryResult.loading}
              onClick={() => void loadMoreProjects(nextProjectsCursor)}
            >
              {t("project:load_more")}
            </Button>
          )}
          {nextLabelsCursor && (
            <Button
              size="sm"
              variant="outline"
              disabled={issueLabelsQueryResult.loading}
              onClick={() => void loadMoreLabels(nextLabelsCursor)}
            >
              {t("label:load_more")}
            </Button>
          )}
          {cycles.controls}
        </div>
        {(projectsLoadFailed || projectsQueryResult.error) && (
          <p role="alert">{t("project:load_failed")}</p>
        )}
        {(labelsLoadFailed || issueLabelsQueryResult.error) && (
          <p role="alert">{t("label:load_failed")}</p>
        )}
      </>
    ),
  };
}
