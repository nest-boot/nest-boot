import { Link } from "@/components/link.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import type { ListedIssue } from "./use-issue-list.js";

export function IssueTitle({
  issue,
}: {
  issue: Pick<ListedIssue, "id" | "number" | "title">;
}) {
  const { slug: workspaceSlug } = useSelectedWorkspaceContext();
  return (
    <div className="flex min-w-0 items-baseline gap-2">
      <span className="text-muted-foreground tabular-nums">
        #{issue.number}
      </span>
      <Link
        className="min-w-0 flex-1 font-medium wrap-anywhere hover:underline"
        to="/workspaces/$workspaceSlug/issues/$issueId"
        params={{ workspaceSlug, issueId: issue.id }}
      >
        {issue.title}
      </Link>
    </div>
  );
}
