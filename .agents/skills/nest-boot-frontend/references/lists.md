# Lists and detail navigation

Paths below start at `apps/project-manager/web`. Workspace examples live under `app/_authenticated/workspaces/$workspaceSlug/`.

## Trace a list change

In `issues/components/workspace-issues.tsx`, follow a search from `DataFilter` to `schemas/issue-search-schema.ts` and the Apollo variables.

- Use one controlled `query`, `filter` and `orderBy`. Match text limits, operators and allowed order pairs to the schema. Preserve meaningful `0` and `false` values. Apply ordering to the server query before paging.
- Parse through `getListSearch` in `lib/graphql-connection.ts`, preserve the active view and reset the cursor when criteria change. Keep page controls on the current criteria. Translate UI-only view choices to the operation's supported variables.
- For a column-based list, see `files/page.tsx` for `DataTable`, row actions and pagination. Use `ConnectionNavigation` for forward-only connections with a custom body such as issues. Retain the app's existing URL cursor helpers where present.
- Keep the current view visible at phone width. In `projects/page.tsx` switching between active, archive and trash clears an incompatible status filter. Page commands can collapse into overflow.

## Open a shared URL with a selected label

The first page of options can omit the selected ID. Inspect `issues/components/issue-list-filters.tsx` and `hooks/use-filter-options.ts`. Keep IDs in the URL and GraphQL filter. Supply labels through `resolveSelectedOptions` for missing values, using the same workspace and permissions as the list. Batch when the schema supports filtering by IDs. Otherwise fetch just the missing records, leaving normal option paging intact.

Reload with a label from page two and inspect the closed tag and outgoing variables. Also try an invalid search. Keep the filter editable beside `ListReadError` and reserve the empty state for a successful zero-row result.

## Return from a detail

Pair the list with `issues/$issueId/page.tsx`. The example's `web/hooks/use-resource-navigation.ts` exports `useStoredResourceSearch` for a list without adjacent-record navigation. Scope the key by user ID, workspace ID and resource. Record the new validated criteria when the user applies them so an immediate click cannot outrun a route effect. Pass the stored search to the parent link in `Page.breadcrumbActions`. With no saved visit, use the list defaults. For previous and next record links, inspect the full `useResourceNavigation` hook and its cursor contract.

Check a quick search → open → return, a directly opened detail, and the same route in another workspace. See `../e2e/workspace-interactions.spec.ts` and `../e2e/project.spec.ts`.
