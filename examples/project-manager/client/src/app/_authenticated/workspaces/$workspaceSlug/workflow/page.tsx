import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/workflow/",
)({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/workspaces/$workspaceSlug/issue-statuses",
      params,
    });
  },
});
