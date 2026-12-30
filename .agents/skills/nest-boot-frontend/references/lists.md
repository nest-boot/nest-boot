# Lists and detail navigation

Paths below start at `apps/project-manager/web`. Workspace examples live under `app/_authenticated/workspaces/$workspaceSlug/`.

## Check which component owns the layout

Trace each route's normal content, including shared components. In a workspace, `issues/page.tsx` handles denied access and delegates the list to `issues/components/workspace-issues.tsx`. Its `Page` owns the create action. Its `PageLayout` and `PageLayoutSection` group the view, filters, editor and results. The service account creation route delegates the grid to `components/workspace-service-account-form.tsx` under the web root.

For a single card, use one full-width `PageLayoutSection` inside `PageLayout`. The admin, user and workspace API key routes share this structure in `components/api-keys-page.tsx`. Keep the grid there so every route renders it once. For multiple regions, give each a section. Include setup screens such as the disabled branch in `triage/page.tsx`. Redirects, standalone authentication and invitation screens, and brief loading, access or error messages have separate presentation.

In Project Manager, `LayoutContent` renders one local `LayoutToolbar`. The left
`Menu` opens the drawer on phones. Only the workspace shell passes a disabled
`Bot` placeholder through `toolbarAction`, visible at all widths. Give both
icons 20 × 20 CSS pixels inside 44 × 44 buttons with localized names.
Preserve the desktop `PanelLeft` toggle. In `web/test/e2e/sidebar-layout.spec.ts`,
check the rendered SVG and button sizes separately, drawer access, safe-area
clearance for the final row and desktop resizing. Use the same toolbar
clearance for scroll padding, content padding and the toast portal. Open the
drawer while a save notification is visible and check the menu hit target.

## Give each work area one Card

For [workspace settings](https://github.com/nest-boot/nest-boot/blob/main/apps/project-manager/web/README.md#workspace-settings), group links on `settings/page.tsx` and use `SettingsPage` for a focused editor with a workspace-scoped return link. Keep the page heading on `Page`. Use `PageLayoutSection` with `title` for an `h2` and `description` for supporting text above cards. Check installed props before reusing this pattern elsewhere. Filter links and summary fields by read access, omit empty groups and check direct entry separately. Keep a row navigable if its summary fails to load. Show a partial count as a lower bound when the connection has another page. Test the saved URL, browser Back and mobile navigation. Keep existing label and status URLs when changing menu placement.

On the workspace canvas, follow the [Card examples](https://github.com/nest-boot/nest-boot/blob/main/apps/project-manager/web/README.md#card-boundaries). Check which component renders the surface before adding a wrapper. Page actions, navigation and brief status feedback can stay on the canvas.

- In `issues/components/workspace-issues.tsx`, keep the filters, count and responsive results together. `IssueEditor` owns its Card and renders beside the list. Keep field controls in `CardContent` and save and cancel actions in `CardFooter`. Test both actions during a pending write.
- In `components/detail-layout.tsx`, let each feature supply its own Card. Skip absent descriptions and attachments. Keep nested replies or label edits within their existing group. Use `CardAction` for controls beside a title.
- Check `web/test/e2e/card-layout.spec.ts` and `web/test/e2e/page-sections.spec.ts` for nested surfaces across component boundaries, mobile spacing and reading order. Check the installed `PageLayoutSection` if a flattened column still adds margins to the grid gap.

## Check the rendered list

Use a real, permission-checked `Link` for the primary name in both table
and compact rows. Keep row clicks as a pointer convenience and stop the link
click from navigating twice. Verify Tab and Enter with the admin users and
workspace members pages. See [Shopify Table](https://shopify.dev/docs/api/app-home/latest/web-components/layout-and-structure/table).

When a search or filter returns no matches, keep the controls visible and
suggest adjusting the criteria. Reserve the first-use message for an empty
collection. Preserve the search on creation and offer a way to open the new
record if the current result set may exclude it. See [empty states](https://shopify.dev/docs/api/app-home/latest/web-components/feedback-and-status-indicators/empty-state).

For a list that inserts an editor above the results, test editing the last
visible row of a long list. `components/form/inline-editor.tsx` reveals and
focuses the editor, compares named controls on navigation and accepts changes
from widgets outside FormData. Test that typing, canceling navigation and
restoring the original values all behave correctly.

## Choose a width for the workflow

Set `Page.variant` where the screen is rendered. Use `full` when comparing columns or working across panels, including task and project lists, cycles, triage, members, files, administrator users and the shared API key list. Keep the default for overviews and project and task details. Use `compact` for focused forms, workspace settings, profile, security, labels and statuses. See the [page width guide](https://github.com/nest-boot/nest-boot/blob/main/apps/project-manager/web/README.md#page-width-and-sections).

Keep the header aligned during loading, permission checks and editing. Constrain inline forms separately, as in `issues/components/issue-editor.tsx`. A section with `span="full"` fills the existing grid. Check the actual page width beside the sidebar and verify mobile controls remain reachable.

## Preserve full titles

Follow the [task and project headings](https://github.com/nest-boot/nest-boot/blob/main/apps/project-manager/web/README.md#long-page-titles). Supply `Page.title` with a single complete string including any record number. Let the installed `PageTitle` measure overflow and offer a popover. Avoid route-level line wrapping, manual shortening and duplicate triggers. Keep descriptions and list links free to wrap.

In `web/test/e2e/compact-workspace.spec.ts`, check a title after editing, a read-only detail and a touch user opening and dismissing the full name. Verify the heading keeps its accessible name and the extra button goes away when the page widens.

## Arrange related regions

`components/detail-layout.tsx` groups detail content and discussion beside a properties column. On a narrow grid show attributes before content, related work and comments. Use `Page.primaryAction` for editing, share `IssueEditor` with the task table and keep comment drafts mounted. Honor permissions and archive state.

In `cycles/page.tsx` cap navigation at 20rem and switch to `Select` below 48rem of page width. In `agent/workspace-conversations.tsx` switch the picker to a `Sheet` while keeping the conversation mounted. Verify that the selected work is in view with long lists in [compact workspace tests](https://github.com/nest-boot/nest-boot/blob/main/apps/project-manager/web/test/e2e/compact-workspace.spec.ts).

Scope the active cycle, in-progress project count and open task count to the selected workspace. Keep permission gates, lower bounds and retry. Put workspace Members and API Keys under Settings with separate read permissions and a breadcrumb back to Settings.

## Trace a list change

In `issues/components/workspace-issues.tsx` and `projects/page.tsx`, follow `DataFilter` through `useWorkspaceDataView` to the route schema and Apollo variables. The workspace hook connects saved views, URL state and resource permissions to `useDataView`.

- Use one controlled `query`, `filter` and `orderBy`. Match text limits, operators and allowed order pairs to the schema. Preserve meaningful `0` and `false` values. Apply ordering to the server query before paging.
- Keep list and count requests separate. With `useDataView`, changes to search and filters reset the cursor and refresh both requests. Sorting and paging only fetch rows. Use `requestKey` for additional fields needed by the row query.
- Pass `filterProps` to `DataFilter` and `tableProps` to `DataTable`. In Project Manager, `useWorkspaceDataView` supplies the localized count or retry action through `tableProps.summary`. Let `DataTable` render it alongside `pagination`. For a custom card layout, render `data` in `visibleColumns` order and use `PaginationButtons`. Retain existing URL cursor helpers on other lists.
- Use `viewId` for preset IDs (`active`, `archive`, `trash`) and custom view UUIDs. Derive archive and trash behavior from `filter`. Keep the current view visible at phone width. Page commands can collapse into overflow.

## Review a task table

Keep one `DataTable` for desktop and mobile. The viewport controls automatic list mode below 48rem. A narrow page grid on desktop still uses a table. Use `listSlot: "title"` for the main link. Other columns default to `field`. Check that row actions share the title line and the fields use the full width below it. Keep sorting in `DataFilter` and preserve actions and cursors across viewport changes. Use role `listitem` on a phone and `row` on desktop.

Start at `issues/components/use-issue-columns.tsx`. The list, project detail, cycle and triage tables share `IssueTitle`. Keep context-specific columns and interactions local. Use `rowActions` for permitted edit, archive, restore and trash commands. Omit the menu when no actions apply. A triage decision with its own form can stay in a cell.

Manual order displays the stored task order without move controls. In `web/test/e2e/issue-order.spec.ts`, check sorting, narrow-screen status visibility and the project column beside pinned actions when estimates are enabled. Use 任务 for Issue in Chinese UI copy.

## Open a shared URL with a selected label

The first page of options can omit the selected ID. Inspect `issues/components/use-issue-list-filters.tsx` and `hooks/use-filter-options.ts`. Keep IDs in the URL and GraphQL filter. Supply labels through `resolveSelectedOptions` for missing values, using the same workspace and permissions as the list. Batch when the schema supports filtering by IDs. Otherwise fetch just the missing records, leaving normal option paging intact.

Reload with a label from page two and inspect the closed tag and outgoing variables. Also try an invalid search. Keep the filter editable beside `ListReadError` and reserve the empty state for a successful zero-row result.

## Return from a detail

Pair the list with `issues/$issueId/page.tsx`. The example's `web/hooks/use-resource-navigation.ts` exports `useStoredResourceSearch` for a list without adjacent-record navigation. Scope the key by user ID, workspace ID and resource. Record the new validated criteria when the user applies them so an immediate click cannot outrun a route effect. Pass the stored search to the parent link in `Page.breadcrumbActions`. With no saved visit, use the list defaults. For previous and next record links, inspect the full `useResourceNavigation` hook and its cursor contract.

Check a quick search → open → return, a directly opened detail, and the same route in another workspace. See `web/test/e2e/workspace-interactions.spec.ts` and `web/test/e2e/project.spec.ts`.
