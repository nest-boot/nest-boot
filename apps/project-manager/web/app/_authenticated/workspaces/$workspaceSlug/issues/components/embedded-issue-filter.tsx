import { DataFilter } from "@/components/thread-ui/data-filter/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { ListReadError } from "@/components/query-feedback.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { useIssueCoreFilters } from "./use-issue-list-filters.js";
import { useIssueStatusOptions } from "./use-issue-status-options.js";
import type { DataFilterProps } from "@/components/thread-ui/data-filter/index.js";

// Defer the option queries until the list actually needs a filter bar.
export function EmbeddedIssueFilter({
  filterProps,
}: {
  filterProps: DataFilterProps;
}) {
  const workspace = useSelectedWorkspaceContext();
  const canReadStatus = useAbility().can("read", "IssueStatus");
  const { statusOptions, workspaceIssueStatuses } = useIssueStatusOptions(
    workspace.slug,
    !canReadStatus,
  );
  const { filters, search, feedback } = useIssueCoreFilters(
    canReadStatus ? statusOptions : undefined,
  );
  return (
    <>
      <DataFilter
        {...filterProps}
        size="sm"
        filters={filters}
        search={search}
      />
      {feedback}
      {workspaceIssueStatuses.error && (
        <ListReadError
          error={workspaceIssueStatuses.error}
          retry={workspaceIssueStatuses.refetch}
        />
      )}
    </>
  );
}
