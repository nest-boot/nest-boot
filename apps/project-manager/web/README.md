# Project Manager client

TanStack Start client for the Nest Boot reference application. It uses Apollo
Client and GraphQL for browser authentication and application APIs, including
social and generic OAuth authorization flows. Better Auth remains an internal
server implementation detail. The UI uses Thread UI, internationalization and Playwright end-to-end
tests. Thread UI combines React, Base UI, Tailwind Variants and Lucide icons.

Email/password flows use GraphQL end to end. The example includes persistent
and browser-session sign-in, enumeration-safe password recovery, reset-token
handling, registration verification with resend and callback states, and
authenticated password changes under `/user/security`. The security page also
lists active sessions and can revoke one or every other session. The personal
profile page at `/user/profile` supports a two-stage email change that confirms
the current address before verifying the new address.

## Run locally

Follow the [project manager setup](../README.md#run-locally) to run the UI and backend together at `http://localhost:3000`. Run the shadcn commands below from `apps/project-manager`.

## UI components

See [nest-boot-frontend](../../../.agents/skills/nest-boot-frontend/SKILL.md) for examples of integrating lists and editors with this app. Use [thread-ui](../../../.agents/skills/thread-ui/SKILL.md) for component APIs and installation.

`components.json` selects the shadcn `base-rhea` style and the
[Thread UI registry](https://thread-ui.vercel.app/r/registry.json). Components
are checked into `web/components/thread-ui`. Thread UI
translations are in `locales/{en,zh}/thread-ui.json` under the [application root](../).

The Thread UI [MarkdownEditor](components/thread-ui/markdown-editor/index.tsx)
loads Plate on demand. It accepts Markdown through `value` and emits Markdown
through `onValueChange`. Supply a `label` for screen readers and a `name` for
native form submission. Type Markdown directly or paste formatted text.
The editor has no field wrapper. Use `contentClassName` to style both the
loading placeholder and the editable surface.
The editor forwards pasted and dropped files through `onFiles`. Plate's
`DndPlugin` and slash command plugins are enabled by default. Set `dnd={false}`
or `slashCommand={false}` to turn off either interaction independently.
When a draft already contains text, the focused empty paragraph shows a
localized slash command hint. The hint stays out of the Markdown value.
The Thread UI [MarkdownInput](components/thread-ui/markdown-input/index.tsx)
combines Field with MarkdownEditor and shares the Textarea surface. It adds a
visible label and displays an error in place of the optional description.

The workspace [DescriptionFields](app/_authenticated/workspaces/$workspaceSlug/components/description-fields.tsx)
combines the title, MarkdownInput, properties and attachment controls. It manages
uploads and disables block dragging with `dnd={false}`. Pasting or
dropping files still works. Dialogs render the fields directly, with a minimum
description height of 96px. On the issue detail page, the title, description,
properties and attachments share one Card. The description grows from 150px.
Providing `onSuggest` enables a selection menu backed by Plate AI for polish, rewrite
and continuation. The callback receives the action, selected plain text and
an abort signal, and returns a `Promise<Response>` with an AI SDK UI message stream.
For new and existing descriptions, `DescriptionFields` uses its `resource` to check
update permission, enforce the character limit and post only `{ action, text }`
to `/issues/writing` or `/projects/writing`. The editor uses `useChat` to preview
incoming text. Only a completed suggestion can be applied, in one undoable edit
after confirmation. GraphQL continues to save the Markdown string.

Business pages use `Page` for the header, one `PageLayout` for the content grid
and a `PageLayoutSection` per region. Even a single card goes in a full-width
section. The three API key lists share [one layout](components/api-keys-page.tsx).
Check shared forms and screens before adding a grid to a route. Dedicated
authentication and invitation screens keep their own shells. Brief loading,
error and permission messages can render directly inside `Page`.

The [Thread UI List](components/thread-ui/list/index.tsx) displays short groups of
rows with optional icons, descriptions and actions. Install it from the registry
with `@thread-ui/list`. Use `items` for data-driven rows or compose `ListItem`
children for custom JSX. Both forms share the same layout.

Install `@thread-ui/card` separately and wrap standalone lists in `<Card flush>`.
Use `List` directly in an existing container. Rows own the padding so
highlights fill the card and dividers align with the icon and trailing action.

For settings, use `ListItemValue` in a link’s actions for the current summary
and a right chevron for navigation. Use `ListSelect` with up/down chevrons
for one editable choice on the current page. The row is a single
combobox with an accessible label and description. On mobile and desktop,
titles and descriptions each use one line. CSS adds an ellipsis
on overflow and keeps the full text available to assistive technology.
A long value wraps onto the next line when it cannot fit beside the text.
The parent form owns the draft, permissions and save action.

```tsx
<Card flush>
  <List aria-label={groupTitle}>
    <ListSelect
      label={label}
      description={hint}
      icon={<Languages />}
      items={languages}
      value={language}
      disabled={!writable || pending}
      onValueChange={(value) => {
        if (value !== null) setLanguage(value);
      }}
    />
  </List>
</Card>
```

The profile and general workspace settings pages share
[RegionalPreferencesSection](components/form/regional-preferences-section.tsx).
Keep the name fields and the language and time zone list in separate cards
inside one form. Its SaveBar saves or discards both cards together. Email
verification and workspace leave/delete actions stay outside that form.

Use the regular `Select` for a separate form field. Keep `ListItem.actions`
for independent controls such as a labeled switch. Put destructive actions in
separate Cards with full descriptions and right-aligned footer buttons.
Rows wrap long values, including time zones. Check [list keyboard and layout
tests](test/integration/list.spec.tsx) and [regional preferences](test/e2e/regional-preferences.spec.ts)
when changing the picker or refreshing the Select primitives.

Use `toast.add({ type: "success", title: "..." })` from
`@/components/thread-ui/toast` for notifications. `AppProvider` mounts the
matching Base UI toaster. Keep `i18next` as a runtime dependency and
`react-day-picker` at the version required by Thread UI's calendar registry.

Check a registry update in a disposable copy before overwriting local source.
Preserve the text filter's `maxLength`, boolean labels and the exported
`useStoredResourceSearch` hook. Check [workspace interactions](test/e2e/workspace-interactions.spec.ts)
after updating filters. Preserve localized accessibility labels.
Follow the [namespace map and Chinese terminology](../README.md#translations).
Sort labels in [useListSort](hooks/use-list-sort.ts) share `common:field.*`
with the editor. Define each field alongside its directions. A member’s creation
time is the date they joined, so the member list supplies its own label for
`CREATED_AT` to match the filter and column. Thread UI supplies the direction labels. For tables, update `use-table-columns.tsx` alongside `index.tsx` and verify
row drop events, pinned actions and [task ordering](test/e2e/issue-order.spec.ts).
For layout changes, check [mobile navigation](test/e2e/sidebar-layout.spec.ts)
at the bottom of the viewport and the workspace action passed to `LayoutContent`.

Use Thread UI `Input` with native date and number types when a form relies on
`FormData`, required fields or date bounds. Keep workspace dates in their
calendar timezone. The file input feeds `useWorkspaceFileCreate`, which can
resume checking an accepted import without uploading it again.

Refresh installed Thread UI components through the registry without adding
test-only component extensions. End-to-end tests default to English and locate
registry controls by role and translated accessible name; language preference
tests also cover Chinese. Resource creation and long permission forms use
standalone pages; confirmation dialogs retain their viewport bounds.

The shared hook and connection helpers are also installed from the registry:

```bash
pnpm exec shadcn add @thread-ui/use-resource-navigation @thread-ui/graphql-connection --overwrite
```

Import them from `@/hooks/use-resource-navigation` and `@/lib/graphql-connection`.
Use `getPreviousSearch` / `getNextSearch` with connection `pageInfo` for list
pagination, and `createConnectionCursor` inside detail-query closures.
Business search schemas remain in `web/schemas`.

The theme comes from `@thread-ui/default-theme` (replacing `@thread-ui/theme`). After refreshing components, refresh
the theme last.

```bash
pnpm exec shadcn add @thread-ui/default-theme --overwrite
```

This `registry:theme` item writes colors, radii, and base styles into
`web/styles.css`, as configured in `components.json`; it is not a runtime CSS
package. Keep the Tailwind imports and generated styles in that entry point,
without a separate local palette. Pages use `bg-canvas` and sidebars use `bg-sidebar`, both supplied by the theme.
Remove obsolete topbar tokens when refreshing an older installation; the CLI
merges theme declarations and does not delete retired selectors.
Retain Tailwind's default sans and monospace families: omit the registry's
self-referencing `--font-sans` and undefined `--font-geist-mono` alias unless
the application supplies those fonts. `--font-heading` uses the sans family.

ESLint includes [@shadcn/lint](https://github.com/shadcn-ui/lint) checks for
component restyling, raw colors, arbitrary values, inline styles, dynamic
component classes, and unknown Tailwind classes. Prefer default component
styles and existing `variant`/`size` props. Use `FormLayout` with
`FormLayoutItem` for form layout and plain `div` elements for other custom
layout; do not add Card or Field styling exceptions to the lint rules.
Keep a card's own title and description in `CardHeader`, the body in `CardContent`,
and actions for an independently submitted card in `CardFooter`. When a submit
button is outside its form, connect it to the form's `id` with the native `form`
attribute so validation, Enter-key submission, and loading states keep working.

Use [FormDialog](components/form/form-dialog.tsx) for native forms opened
from list actions. Include changes outside FormData in the draft check.
Use the same issue dialog with a fixed parent when creating a sub-issue.
Keep a keyboard-accessible detail link in the primary cell. Distinguish
filtered results with no matches from an empty collection.

### Card boundaries

On the workspace canvas, place independent content in a Thread UI `Card`.
Install `@thread-ui/card` and import from `@/components/thread-ui/card/index.js`.
Card uses one responsive spacing scale (12px on mobile, 16px from md) without a `size` prop.
The theme supplies the surface in both color modes. Keep page headings,
navigation and short loading or permission messages on the canvas. Check
what shared children render before adding a wrapper.

| Area                 | Card composition                                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lists                | Put the view selector, `DataFilter`, result count, rows or empty state and pagination in one Card. Keep mobile rows and comments separated by dividers. |
| Editors              | Open list editors in a dialog. Keep small inline changes such as assigning labels inside their existing Card.                                           |
| Details              | Group description, discussion, properties and related records by purpose. Render optional Cards only when their content exists.                         |
| Cycles and assistant | Give the chooser and the selected content their own Cards. Keep the cycle report and its tasks together.                                                |

`PageLayoutSection` spaces sibling Cards. When a narrow detail column
uses `display: contents`, the grid supplies the gap. Verify this behavior in
[page sections](test/e2e/page-sections.spec.ts) and check the rendered surfaces
in [card layout](test/e2e/card-layout.spec.ts).

### Workspace settings

The [settings index](app/_authenticated/workspaces/$workspaceSlug/settings/page.tsx)
groups destinations by workspace, issue, project and workflow. Give each
destination a router link through `ListItem.render`. The whole row is clickable.
Keep the accessible link name equal to the destination title. Associate the
description and optional summary with the link via `aria-describedby`.

The workspace layout reads `workflowSettings` with the workspace identity.
Show Cycles and Triage in the sidebar only when enabled and readable.
Keep their settings links available to users with settings access. Refresh
the layout after saving either workflow so the sidebar updates immediately.

The Workspace group contains General, Members, API Keys and Agent skills.
Show each management link only to members with the corresponding read permission.
The three lists live under `/workspaces/$workspaceSlug/settings/` at `members`,
`api-keys` and `agent-skills`. Keep their full-width layout and breadcrumb back
to Settings. Personal and administrator API keys stay in their own navigation.

Skill titles and rows open the editor at `agent-skills/$skillId`. Fetch the
instructions there. Readers use the same form with read-only fields. The
breadcrumb restores the list search, order and page for the current user and
workspace. Create skills in a dialog on the list.

The index requests only permitted summaries in `WorkspaceSettingsOverview`.
It skips the query when only the Workspace group is visible. Label counts stop at the
first page and show `20+` if there is more. An unavailable summary leaves
the link usable. Avoid displaying missing data as zero or disabled.

[SettingsPage](app/_authenticated/workspaces/$workspaceSlug/settings/settings-page.tsx)
provides a compact `Page`, a return link and a single `PageLayout`. Each
detail supplies its own `PageLayoutSection` children. The Thread UI
[section component](components/thread-ui/page-layout/index.tsx) accepts
`title` and `description` for headings and supporting text above the card.
The page title is an `h1`, section titles use `h2`, and headings specific
to a card stay in `CardHeader`.

Use one [SaveBar](components/form/save-bar.tsx) outside the cards for a page
that saves its settings together. The bar targets a native form and appears
only when a writable editor has changes to send. TanStack Form owns values,
submission and reset. [useSettingsForm](app/_authenticated/workspaces/$workspaceSlug/settings/use-settings-form.ts)
shares this behavior across estimates, triage intelligence and cycle settings.
Keep dialog actions in the dialog.

Pair `<form id={form.formId} onSubmit={form.onSubmit}>` with `<SaveBar form={form} />`. Pass a stable
`formId` to `useForm` if the editor needs a specific HTML ID. The project wrapper
shares the draft and submission state from [usePageForm](hooks/use-page-form.ts)
with the navigation guard and the controlled Thread UI bar. Include pending
uploads or label creation in `busy` to protect work in flight. Configure the form
with the same `changes` function used for writes, the write permission and
any custom `saveAction`. This keeps visibility, reset and navigation consistent
without passing state to the bar. Keep validation and writes in the form owner. Update the saved baseline only after success. [LayoutTopOverlay](components/thread-ui/layout/index.tsx)
renders the bar through a portal above the scroll viewport. On desktop the pill stays
centered in the main pane as the sidebar changes width. The pill may cover
part of the title. Keep the normal page title width and ellipsis behavior
when the overlay appears. On phones the bar covers the page header with
**×** (Discard) and **✓** (Save). Align the buttons with the bottom toolbar
at 16px plus each side’s safe area. Keep the covered back button out of
the tab order and give both buttons localized accessible names.
Scroll padding in `LayoutContent` keeps focused fields below the bar.
Place the consequences of disabling cycles directly below the scheduling
switch so they are visible before saving.
Refresh `@thread-ui/layout` with `@thread-ui/save-bar` and verify [save bar behavior](test/e2e/save-bar.spec.ts).

See the [settings guide](../../../.agents/skills/nest-boot-frontend/references/settings.md)
and [browser regressions](test/e2e/save-bar.spec.ts).

- `settings/general` owns workspace details, leaving and deletion. A slug change
  replaces the URL and keeps the general editor open.
- `settings/estimates`, `settings/triage` and `settings/cycles`
  check cycle read access before loading. Save actions require cycle write
  access. Estimates split the scale and scoring rules into two cards.
  Turning estimates off drops unsaved rule edits and preserves saved rules.
  Keep the scale-change note visible outside the single-line description.
  Triage settings use one form and save bar for the inbox switches and
  suggestion modes. Toggling intake also requires issue status write access.
  Priority stays visible but disabled when intake is off. Suggestions work
  independently on issues outside triage. The
  [cycle form](app/_authenticated/workspaces/$workspaceSlug/settings/cycles/cycle-settings.tsx)
  has two layout sections and one save bar. The first section contains the
  switch card and, when enabled, a separate schedule card. The second keeps
  assignment rules visible but disabled while scheduling is off. Disabling
  scheduling sends only `cyclesEnabled: false` and preserves saved rules.
- `settings/issue-labels`, `settings/issue-statuses`, `settings/project-labels` and
  `settings/project-statuses` each use their own permissions. Open them through Settings in the sidebar.

Exercise [settings navigation](test/e2e/settings.spec.ts) and the affected save
flow after changing a destination. See the [Linear settings reference](../LINEAR-SETTINGS.md)
for the observed grouping and how it maps to this workspace.

### Long page titles

Pass the full string to `Page.title`. For example, the [task detail page](./app/_authenticated/workspaces/$workspaceSlug/issues/$issueId/page.tsx)
includes the task number and name in one string. The [project detail page](./app/_authenticated/workspaces/$workspaceSlug/projects/$projectId/page.tsx)
passes the project name directly. Keep the title on one line so the back
and edit controls remain available. Descriptions and task links can wrap.

Thread UI measures the space left for the title after the actions. Hover,
tap or press Enter or Space on a clipped heading to read the full title.
Escape or an outside press dismisses the popover. The complete text stays
accessible to screen readers. A title that fits has no extra button.
A wrapping span or a string shortened by the route bypasses this behavior.

When refreshing `@thread-ui/page`, check that `page-title.tsx` and the Thread UI
Popover are installed. Verify title edits, read-only pages, touch dismissal
and resizing in [the compact workspace tests](test/e2e/compact-workspace.spec.ts).

### Page width and sections

Choose the outer `Page` variant for the task. Keep it stable across viewport
sizes, loading states and permission checks. Each `PageLayoutSection` spans
the grid inside that width. A full section still respects the page limit.

| Page variant              | Content width                             | Project Manager examples                                                                                                  |
| ------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `full`                    | Available space after sidebar and padding | Task and project lists, cycles, triage, workspace members, files, all three API key lists and the administrator user list |
| `default` (omit the prop) | Up to 64rem                               | Overviews, task and project details, system account list and personal workspace list                                      |
| `compact`                 | Up to 42rem                               | Workspace settings, profile, security, task and project labels and statuses, focused create, invite and account forms     |

Keep the task editor and triage form at a readable width within their wide lists.
Use `FormLayout` for their fields. With the default theme, fractional page sections
stack below 48rem of grid width, so a compact page keeps its sections stacked.
Check [page widths](test/e2e/sidebar-layout.spec.ts) with the sidebar visible on
desktop and verify lists, row actions and pagination on a phone.

### Arrange columns by task

The page grid responds to available space after the sidebar and padding.
Use direct `PageLayoutSection` children and keep drafts mounted during resize.

| Screen              | Wide grid                                             | Below 48rem of grid width                        |
| ------------------- | ----------------------------------------------------- | ------------------------------------------------ |
| Issue details       | `2/3` issue and comments, `1/3` labels and relations  | Issue, related work, then comments               |
| Project details     | `2/3` work and comments, `1/3` properties and links   | Properties, content, related work, then comments |
| Cycles              | Navigation capped at 20rem beside the chart and tasks | Cycle selector above the selected report         |
| Workspace assistant | `1/3` conversations and `2/3` chat                    | History sheet beside the new conversation button |
| Workspace overview  | Active cycle above two equal count cards              | Stack the progress and count cards               |

Use `DetailLayout` on details. The app maintains [`PropertyList`](components/property-list/index.tsx)
and its selectors in `web/components/property-list`. They compose Thread UI controls.
Project and read-only issue details wrap a named `PropertyList` in `Card` and `CardContent`. Use `PropertyRow` for read-only values, `PropertySelect` for
inline choices and `PropertyTrigger` for a custom popover such as a date picker.
The application supplies the options, search callbacks and permissions.
Issue, sub-issue and project dialogs and editable issue details use `PropertyBar` with
`variant="chip"` selectors and a date picker. Place properties and attachments
below the Markdown editor. Use one Card on the issue detail page and render
the fields directly in dialogs.
Use `WorkspaceMemberSelect` for assignees and leaders. In the project editor,
place its `multiple` variant next to the leader. Pass the selected IDs through
`value` and `onChange`, and supply `initialMembers` for names and avatars
outside the first page. Keep the current leader selected and locked. Changing
the leader leaves the previous leader in the member list until removed.
Project details open their editor with `Page.primaryAction`.
Issue details support editing in place. The title, description and compact property
rows share one draft and SaveBar. Label assignments use the same draft. Creating a
label adds it to the workspace immediately. Discarding the draft cancels the
assignment and leaves the new label in the workspace. Send only changed fields. Keep comments and
related records outside the form so their drafts survive saving or discarding the issue.
Hide editing when permissions or archival state prevent updates. Link the Cycles page to the compact cycle settings page. Personal and administrator overviews have three peer shortcuts.
[Layout tests](test/e2e/page-sections.spec.ts) check the sidebar transition.
[Compact workspace tests](test/e2e/compact-workspace.spec.ts) cover a full schedule,
20 conversations, long discussions, attachments, draft preservation and editing.

### Field labels

Read the label with its page, dialog or section heading. Omit the resource
name when the heading already identifies it. Keep it when a user needs it to
tell two fields apart, including on a narrow screen or in a standalone menu.

| Context                              | 中文                 | English                      | Translation key                       |
| ------------------------------------ | -------------------- | ---------------------------- | ------------------------------------- |
| Project form and project list column | 名称                 | Name                         | `common:field.name`                   |
| Project properties                   | 负责人               | Leader                       | `project:leader.label`                |
| Project membership                   | 成员                 | Members                      | `common:field.members`                |
| Issue properties                     | 负责人               | Assignee                     | `issue:assignee`                      |
| Two names in one form                | 工作区名称、项目名称 | Workspace name, Project name | Use specific labels for each resource |

Use the same term across forms, table headers, filters and sort menus.
Reuse a [shared key](../README.md#translations) when the meaning matches in
both languages. Project leaders and issue assignees have different roles even
though both are called **负责人** in Chinese.

Show the selected value in a property button. For example, show **待规划 / Backlog**
once for the default project status and preserve workspace-defined names.
Keep **状态 / Status** as the accessible field name. Put explanations in help
text and check both languages with an empty field and a selected value.

### Button labels

Use `common:action.create` for a new record, `common:action.edit` to open
an editor and `common:action.save` for existing records and settings.
Keep one primary action for the task in progress. Hide the list's Create
entry while the dialog owns the draft. Name a specific effect such
as **Mark as duplicate** or **Delete workspace** when a generic verb would
hide its consequences. Where several controls say **Edit**, give each a
clear context and include the visible verb in its accessible name.

See [button copy](../../../.agents/skills/nest-boot-frontend/references/button-copy.md)
for bilingual examples and browser checks.

### Page actions

Use the `Page` Props API: `title`, `description`, `breadcrumbActions`,
`primaryAction`, `secondaryActions`, and `paginationActions`. Pass page bodies
directly as children; Page renders its own header and content. Creation and
detail pages provide an explicit parent breadcrumb with the saved list search.
Top-level pages omit breadcrumbs. Return navigation belongs only in Page
breadcrumbs; do not duplicate it with buttons in form or success-card footers.
Configure `paginationActions.previous` and `paginationActions.next` with
`disabled`, `onAction`, and `render` for router links. Pagination requires both a desktop
viewport and a page at least `@2xl/page` wide (42rem). Page padding belongs to the
outer wrapper, so a compact page can reach that breakpoint and display pagination.
Its default accessible labels are translated through the `thread-ui` namespace.
Use theme color tokens from `web/styles.css` in application code.

On phones the 64px page header stays at the top during scrolling. Its divider
appears when scrolled. The header hides the description and places the primary
action first in a single More menu, followed by secondary actions. Keep important
instructions in the page body. When refreshing `@thread-ui/page`, verify that
the menu still works in landscape and that links retain their destinations.

User, Admin, and Workspace share `AppSidebar`, which composes `LayoutSidebar`
with the brand in `LayoutSidebarHeader`, `LayoutSidebarLogo`, and
`LayoutSidebarTitle`, existing navigation groups in `SidebarContent`,
and `SidebarAccountMenu` in `SidebarFooter`. Desktop navigation collapses to an
icon rail with tooltips. The collapsed header shows the logo and reveals its
expand action on hover or keyboard focus. LayoutSidebarHeader supplies the
translated desktop toggle with its default `PanelLeft` icon.

[LayoutToolbar](components/thread-ui/layout/index.tsx) floats at the bottom
of `LayoutContent`. Only the workspace shell passes a disabled `Bot` placeholder
through `LayoutContent.toolbarAction`. It appears on the right at all widths.
Open the assistant from the sidebar. On phones the left `Menu` button opens
the drawer in all three shells.
Both icons measure 20 × 20 CSS pixels inside 44 × 44 buttons. Keep bottom
clearance in `--toolbar-clearance` for the 44px button, 16px gap
and bottom safe area. The scroll viewport, content and toast portal share
that value. Check the last action at 382 × 580, open the drawer during a
save notification and verify the desktop toggle after resizing.
Menu destinations close the mobile drawer. Account identity and workspace rows
use root props; only additional actions and language/theme submenus are children.
Recent workspaces are loaded and displayed only within Workspace layouts.
User and Admin menus retain the Manage workspaces action without querying the list.
The component uses `thread-ui:sidebarAccountMenu.*`. The app uses `user:menu.*`, `workspace:switcher.*` and each destination’s own title. The former Topbar components
are removed. LayoutContent's outer element is the main landmark; scroll restoration
and scroll-to-top target its inner `[data-slot="layout-content-viewport"]`.

Workspace creation lives at `/user/workspaces/create`, inherits the User layout
and sidebar, and returns to the workspace list with its saved search. Successful
creation opens the new workspace Overview.

API key lists use `DataFilter` and `DataTable`; rows and name links open details.
`DataTable` defaults to `variant="auto"`. A viewport below 48rem turns rows
into list items. Use `listSlot: "title"` for the main link. Row actions sit
at the end of the title line. Other columns default to `field`, with the
header beside the value across the full width. Keep one column model,
one request and one pagination state. Place sort controls in `DataFilter`.

`ResourceTable` uses each resource's stable
`id` for rendering and selection. IDs must remain unique after conversion to
strings, including across pages. Use `DataTable` directly with `getRowId` for
data that needs a custom row key.

Use `resourceActions(resource, index)` and `onResourceClick(resource)` for
resource interactions. Drag handlers receive the event and resource.
For `bulkActions`, `DataTable` supplies the current page's `selectedRows`
and a separate `allRowsSelected` flag for cross-page selection.
A custom `ResourceTable` renderer receives `selectedResources` and `allResourcesSelected`.
Both callbacks expose `isListLayout` for the rendered layout and
`clearSelection` to reset the selection. Column renderers still use the
standard `DataTable` cell context.

For controlled selection, pass `selectedResourceIds` and
`onResourceSelectionChange` (on `DataTable`, `selectedRowIds` and
`onRowSelectionChange`). The callback receives the selected, selectable
resources on the current page after a user edit. Paging, loading and changes
from the owner do not trigger it. A controlled row toggles on click unless
an explicit click handler takes precedence. Omit `bulkActions` to keep the
table header visible and avoid a floating action bar on mobile. Use
`getResourceSelectionLabel` to give each checkbox an accessible name.

Pass `summary` to `DataTable` for optional footer content. The summary sits
at the start and `pagination` at the end. Pagination alone stays centered.
Omit both props to hide the footer. `useWorkspaceDataView` supplies both
through `tableProps`, including localized totals and independent count retries.

In a narrow panel on a wide screen, tables scroll horizontally inside DataTable's `ScrollArea`. Its scrollbar
stays above pinned columns, while pagination and bulk actions stay outside the
scrolling content. Do not add another overflow wrapper around the table.
Define DataTable columns with `createDataTableColumnHelper<Row>()`,
`helper.column(id, options)`, and `helper.columns([...])`. Without an explicit
source, the column ID is a checked field path. Use `field` for a different path,
`getValue` for computed values, or `field: null` for display-only columns such
as status badges and actions. `field` and `getValue` are mutually exclusive.
The former `helper.field()` / `helper.getValue()` methods are replaced by
`helper.column()`. Custom `render(props, context)` functions forward `props`
to the rendered element and read the inferred value from `context.getValue()`
or the complete record from `context.row.original`.
Use `type: "date"` or `type: "datetime"` for date columns and pass
`locale={i18n.resolvedLanguage}` to DataTable so formatting follows the UI
language. Timestamps use the browser time zone; date-only strings retain their
calendar date. Computed columns use `id` and `getValue`; keep business-specific
empty labels in the accessor. Use `align` for column alignment.
Use `DataFilterField` for toolbar filter configurations. `DataFilterItem` is a
standalone controlled condition; `DataFilterItemProps` describes its component
props, including `value` and `onChange`.
Pass built-in views through `views.presets` and saved views through `views.items`.
Both use the same `selectedId` and `onSelect`. Keep IDs unique across the two
lists. Presets appear first and are always read-only. Set `readOnly` on saved
views when the current member cannot edit them.

Configure the display menu with independent `sort` and `columns` props on
`DataFilter`. A single enabled panel opens directly. When both are enabled
the same button opens tabs. Provide `columns.onReorder` to support pointer
dragging and the up and down arrow keys on a column handle. The page supplies
`value.columns` in display order to track edits alongside `orderBy`.
Each entry in `columns.items` has an ID, label and change handler.
Use `visible` for a checkbox or `options` and `value` for a selectable column
such as a label group.

[useDataView](hooks/use-data-view.ts) accepts a page `request`, an optional
`requestCount`, and the column definitions. Pass `filterProps` to DataFilter
and `tableProps` to DataTable. Card layouts can read `data` and `visibleColumns`
directly. The request receives an abort signal, search conditions, order and
cursor. Change `scopeKey` when the dataset changes, or `requestKey` when only
the fields requested for each row change.

A request can return a promise for one page or an observable for live updates.
The first result resolves a refresh. Changing the request inputs, refreshing
again or unmounting the list cancels the previous request and unsubscribes from
live updates. Return `meta` alongside the page to expose additional query data
such as the counts for individual queues.

### Resource components

Use Thread UI `Page` for the title, breadcrumbs and page actions. Put a
[ResourceTable](components/resource-table.tsx) inside a
[ResourceCard](components/resource-card.tsx) in a full-width section.
Keep dialogs alongside the layout so refreshing or retrying the list
preserves drafts. A picker or dialog can render the table directly.

```tsx
<Page title={t("title")} variant="full" primaryAction={createAction}>
  <PageLayout>
    <PageLayoutSection>
      <ResourceCard>
        <ResourceTable
          label={t("title")}
          view={list}
          resourceActions={resourceActions}
          bulkActions={bulkActions}
          empty={t("empty")}
        />
      </ResourceCard>
    </PageLayoutSection>
  </PageLayout>
  {dialog}
</Page>
```

For bulk operations, supply permitted callbacks in `bulkActions.actions`.
Each callback receives `{ criteria, signal, priority }` and returns a job
with `id` and `status`. Pass `bulkActions.getJob(id, signal)` to track
pending jobs. Without it, the table reports submission and refreshes once.
Workspace pages use `useWorkspaceBulkActions` for mutations and status reads.
Other pages can supply their own callbacks without a workspace or jobs route.
The table uses [useResourceBulkActions](components/resource-bulk-actions.tsx)
to confirm the action, submit one mutation, track its job and refresh the list.
It locks its controls during submission. Use `bulkActions.onPendingChange`
when page actions also need to be locked. For custom actions pass a render
function as `bulkActions` instead.

Explicit selections submit `filter.id.$in`. Selecting all matches uses
`view.matching` across cursor changes. Changing the scope, filters, query or
sort clears that selection. Saved views send `customViewId` while their query
and filters are unchanged. Unchecking a row after selecting all matches limits
the selection to the current page. Once the server accepts the job, the list
becomes interactive again. Toasts report the outcome without a navigation action.

Workspace users can check progress after a reload in **Workspace settings →
Background jobs**. Search by the full job name
(such as `issue-bulk-update`) and filter by queue or status. Hover over, focus,
or tap a bulk job’s status badge to see its percentage. The badge shows a
progress ring only when a percentage is available.

For an embedded collection, pass a local `useDataView` result to
`ResourceTable`. Use `ResourceCard` with `title` and `actions` for the header.
Set `collapsed` only for an empty, unfiltered collection. Keep the content
visible for active filters, pagination, errors and other feedback.
`ResourceTable` uses the same filter, rows, pagination and retry behavior
in both layouts and in the picker. Pass a string to `empty` for the standard
empty state or a React element for custom content.

For a local resource picker, connect [ResourcePicker](components/resource-picker.tsx)
to [useWorkspaceConnection](app/_authenticated/workspaces/$workspaceSlug/hooks/use-workspace-connection.ts).
The hook scopes requests to the current user and workspace, passes the abort
signal to Apollo and converts `edges` and `pageInfo` for `useDataView`.
The picker manages its own filters and cursor. The caller owns selected IDs.
The picker opens its own `xl` dialog while mounted. Pass extra
field columns through `columns`. The picker keeps selection and the title in
the first column. At viewport widths below 48rem the dialog opens as a bottom
sheet and the same fields appear as labeled rows.

```tsx
// Use a generated query that accepts first, after and query, and returns
// projects { edges { node { id name } } pageInfo { endCursor hasNextPage } }.
const [value, setValue] = useState<string | null>(null);
const source = useWorkspaceConnection<{ id: string; name: string }>({
  scopeKey: "project-choices",
  search: { placeholder: t("project:list.search") },
  async request(client, options) {
    const { data } = await client.query({
      ...options,
      query: projectChoicesQuery,
    });
    return data?.projects;
  },
});

return (
  <ResourcePicker
    title={t("project:title")}
    onCancel={close}
    onConfirm={() => {
      if (value !== null) selectProject(value);
    }}
    source={source}
    mode="single"
    value={value}
    onChange={setValue}
    label={t("common:field.name")}
    empty={t("project:empty")}
    getLabel={(project) => project.name}
  />
);
```

Use `mode="multiple"` with `useState<string[]>([])` for checkboxes. The
first `onChange` argument contains the complete ordered ID list, including
choices hidden by search or pagination. The second argument contains selected
resources on the visible page in multiple mode or the chosen resource in
single mode. Applied IDs stay checked and disabled and are excluded from retries. Include fixed constraints in `scopeKey` and reset the draft when
the owner changes. For dialogs, confirm the draft before writing and discard
it on cancel. [IssuePickerDialog](app/_authenticated/workspaces/$workspaceSlug/issues/$issueId/components/issue-picker-dialog.tsx)
also shows how to keep completed writes out of a retry.

Task, project, file, agent skill and triage lists use `useWorkspaceDataView` to
synchronize URL parameters, saved views and workspace-scoped Apollo requests.
Pass `route: Route` and declare the Zod schema once in `validateSearch`. The
hook replaces the URL when filters, sorting or columns change. Each resource
has its own saved views. The URL uses `viewId` for a preset ID or custom view UUID.

- Tasks and projects derive the `active`, `archive` and `trash` presets from
  `filter.archived_at` and `filter.trashed_at`. Clearing other filters
  preserves these predicates.
- Files use `all`, `used` and `unused` presets. The latter two supply a boolean
  `used` filter.
- Skills use `urlPagination` to preserve the cursor when changing columns or
  returning from the editor. Paging adds a browser history entry.
- Triage uses Apollo `watchQuery` with a 30-second polling interval. Clearing
  filters retains the current `ready` or `snoozed` queue.

Both hooks accept an optional `requestCount`. Pagination and sorting reuse the
separate count. Without this callback, return `count` alongside `pageInfo` in
each page response or omit it for a list without a total. A count has the
shape `{ count: number, precision: "EXACT" | "AT_LEAST" }`.
Call `refresh()` after editing or `refresh({ firstPage: true })` after archiving.

Views store only visible optional columns. The title stays
first and row actions stay last. A selected label group uses `label:<uuid>`.
The client ignores unknown IDs and only renders columns the member can read.
An absent layout uses the list defaults. An empty array hides all optional
columns. Changing the layout leaves the current page and filters intact.

Creation and details use separate pages at `/user/api-keys/create`,
`/user/api-keys/$apiKeyId`, `/workspaces/$workspaceSlug/settings/api-keys/create`, and
`/workspaces/$workspaceSlug/settings/api-keys/$apiKeyId`. Creation and details both use
compact pages. Details include `PagePagination` and its previous/next
actions, following the registry's narrow-container visibility rule.
The create page reveals the full
key once in a success Card. Keep that secret in component state only, outside
URLs and persistent storage; the creation mutation does not cache it. Details
query through the current user/workspace and allow read-only viewing when the
principal lacks write permission or after permanent revocation; active keys
expose permanent revocation on their detail page, and lists have no inline
enable/disable or delete actions.

The Overview pages are `/user`, `/admin`, and `/workspaces/$workspaceSlug`.
They show authorized links in individual `PageLayoutSection` elements. The
workspace overview requests the active cycle's progress, projects in `STARTED`
and open tasks excluding `COMPLETED`, `CANCELED` and `DUPLICATE`. Archived and
trashed records stay excluded. Read permissions gate fields and shortcuts.
The selected workspace slug travels in `x-workspace`. Counts
preserve the server's lower-bound indicator. If the request fails, the links
remain available alongside a retry action.
Overview sidebar links use `activeOptions={{ exact: true }}`; resource links
remain active on their detail routes. Workspace list rows, workspace switching,
and successful workspace creation open the workspace Overview. The identity
row still opens Profile, and the administrator menu opens `/admin`.
Top-level pages linked from the sidebar have no back action. Details, creation,
and invitation pages retain their return-to-list breadcrumbs.

Shared resource search schemas, their inferred types, and tests live in
`web/schemas`. `lib/graphql-connection.ts` provides `createFilterSchema`, the
`createInputFilterItemSearchSchema`, `createSelectFilterItemSearchSchema`, and
`createDateFilterItemSearchSchema` field factories, the pagination schema factory,
previous/next search helpers, and cursor creation/encoding compatible with the
backend. `createFilterSchema` wraps the field shape in
an optional object; field factories allow omitted values and normalize invalid
field values to `undefined`. Keep reusable functions in `lib` and schema
definitions and inferred types in `schemas`.
Resource key constants and factories live in `lib/resource-keys.ts`; callers add
their user scope. Validated search parameters are passed directly as GraphQL
variables; date-only filter boundaries are normalized by the backend.
Use `date-picker` for calendar days. It sends `YYYY-MM-DD` for both individual
dates and ranges so the backend can apply the request timezone and whole-day
boundaries. Use `datetime-picker` when the API expects exact instants. Its
time controls use the browser timezone and emit UTC ISO timestamps to the
second. The two editors support the same comparison operators and `$between`.
Refresh `@thread-ui/time-picker` and the `thread-ui` translations with DataFilter.

API keys, administrator users, members, and workspaces share
`useResourceNavigation({ key, searchSchema, search?, query? })` for list state and
optional adjacent-record navigation:

```tsx
// List: the URL supplies the authoritative search.
useResourceNavigation({
  key: [currentUser.id, ...userApiKeysResourceKey],
  searchSchema: apiKeySearchSchema,
  search: Route.useSearch(),
});

// Creation: restore the list state for return links, without querying neighbors.
const { backSearch } = useResourceNavigation({
  key: [currentUser.id, ...userApiKeysResourceKey],
  searchSchema: apiKeySearchSchema,
});

// Detail: a stable closure queries neighbors of the current record.
const navigation = useResourceNavigation({
  key: [currentUser.id, ...userApiKeysResourceKey],
  searchSchema: apiKeySearchSchema,
  query, // useCallback(({ search }) => ..., [record, loadNeighbors])
});
```

The hook returns `search`, `setSearch`, `clearSearch`, `backSearch`,
`previousEdge`, `nextEdge`, `loading`, `error`, and `refetch()`.

- The storage key is exactly `resource-navigation:${JSON.stringify(key)}`.
  Callers supply the complete scope: `[currentUser.id, "user", "api-keys"]` for
  personal keys, or `[currentUser.id, "workspaces", workspaceId, "api-keys"]`
  for member keys. The hook does not depend on authentication context or add
  key segments.
- Pass the same `searchSchema` for every caller sharing a key. It must accept
  `{}` and normalize JSON-compatible search values idempotently, including any
  client-side default sort. Resource-specific fields such as `viewId` stay
  in this schema. Invalid stored data is discarded; unavailable storage falls
  back to shared memory for the current tab.
- Supplied `search` is validated and synchronized on mount, value changes, and
  key changes. A query in the same hook sees the supplied state immediately.
  Equal inputs are not reapplied over explicit shared updates. Omitting `search`
  or passing `undefined` only reads saved state. `setSearch` accepts a value or a
  function of the latest stored value (possibly `undefined`); `{}` saves schema
  defaults, while `clearSearch()` or `setSearch(undefined)` removes stored state.
  Invalid updates throw without replacing a valid value. Public `search` and
  `backSearch` use schema defaults when storage is empty, without writing a
  fictitious list visit.
- Without `query`, the hook only manages search state: no request runs, `loading`
  is false, edges and errors are absent, and `refetch()` resolves to `undefined`.
  Details supply a stable `query({ search })` closure that captures the current
  record and calls `createConnectionCursor(record, search)`. Include the record
  in `useCallback` dependencies so browser back/forward and record changes
  trigger new requests. The hook also reruns for key, filter, sort, or other
  non-pagination search changes. Changing only `first`, `last`, `after`, or
  `before` does not repeat adjacent-record queries.
- The cursor utility uses the record ID alone when `orderBy` is absent or null,
  matching the server's default ID ordering. GraphQL order names map to camelCase
  record fields (`CREATED_AT` to `createdAt`); include every supported sort field
  in the detail query. Explicit null values are supported; missing sort fields
  throw and become navigation errors. List pagination is not a record cursor.
  No record or cursor is passed to the hook, and no cursor map is persisted.
- The query returns `{ previousEdge?, nextEdge? }`. Each `ResourceNavigationEdge`
  contains a full `cursor` and `node.id: string | number`. Omit unavailable edges.
  Detail pages use Apollo `useLazyQuery` to fetch both directions in one request:
  the current cursor is `before` with `last: 1` and `after` with `first: 1`, sharing
  filters and ordering. `{}` is a valid result with no neighbors; a missing owner
  returns `undefined` and becomes a navigation error. Obsolete responses are
  ignored; loading and errors hide stale links. `Page.paginationActions` disables
  unavailable previous/next actions. Failed queries show no alert or retry button.
- Detail links consume `backSearch`. Loading and errors preserve saved search.
  Success positions saved search after `previousEdge.cursor`, keeping the current
  record first when returning to the list while retaining filters, sorting, view
  metadata, and page size. No predecessor means the filtered first page. This
  position is saved internally; direct visits without saved search use defaults
  without creating a stored list visit.

The hook imports only React, Zod types, and `lodash-es` (`isEqual`). Native React
effects use stable compared values; new object instances or reordered object
keys do not repeat navigation queries. Changed filters, array order, resource
scope, and query closures still trigger the appropriate updates.

The list URL remains authoritative: a bare list URL resets its search instead of
silently restoring storage. Browser history restores its own URLs; no cross-tab
synchronization or frozen snapshot of changing records is provided.

Administrator user keys are `[currentUser.id, "admin", "users"]`; member keys
are `[currentUser.id, "workspaces", workspaceId, "members"]`. List and neighbor
requests use the same normalized conditions. WorkspaceMember queries explicitly send the
workspace header and verify the returned workspace ID. Workspace management uses
`[currentUser.id, "user", "workspaces"]` without `query`; creation return links
and redirects after leaving or deleting a workspace preserve its saved search.
Workspace settings has no previous/next actions or neighbor requests. Profile
and security remain independent compact forms without record navigation.

Create users at `/admin/users/create` and invite members at
`/workspaces/$workspaceSlug/settings/members/invite`. Both routes check the relevant creation
ability, validate with TanStack Form, and keep submit actions in `CardFooter`.
User creation returns to the refreshed user list. WorkspaceInvitations show the link in a
success Card on the same page; automatic clipboard failures leave the link
available for manual copying, and returning to WorkspaceMembers refreshes the invitation
list. Role choices are restricted to the caller's grantable workspace roles.

Use TanStack Form (`@tanstack/react-form`) for editable forms, including login,
password recovery/change, administrator edits, and password-confirmed account
deletion. Keep values, validation, errors, and submission state in the form;
Apollo mutations still perform requests. Await those requests and any refresh
before ending submission. Separate Card forms save independently, so saving
roles must not reset an unsaved profile draft.

All forms import `useForm` directly from `@tanstack/react-form`. Spread
`defaultFormOptions` from `web/lib/form.ts` and put Zod schemas in
`validators.onDynamic`. Use `form.Field` and bind inputs explicitly with
`field.name`, `field.state.value`, `field.handleChange`, and
`handleFieldBlur(field)`. Format field errors with `getFormErrorMessage` and
pass them to Thread UI's `Input` for accessible descriptions.
Pass the form instance explicitly to `<SubmitButton formApi={form}>`; the shared
button subscribes locally with `useSelector` and keeps request failures retryable.
Pending submissions, business restrictions and unchanged edit forms disable the
native button; schema validity uses `aria-disabled` and TanStack guards the write.

Use `submitForm(event, form)` for HTML submission, including buttons outside the
HTML form associated through their `form` attribute. It prevents duplicate
submissions, clears only request errors, and focuses an invalid input within
that form. Pass a third boolean argument for business restrictions when needed.
Keep HTML forms `noValidate` so browser tooltips do not intercept schema errors.
Schemas validate values without replacing them with transformed output; parse
or normalize the mutation input explicitly (for example, trim names and emails).

Use `useFormChanges` with TanStack Form for editors. Its `defaultValues` keep a
snapshot of normalized loaded values; `getChanges(values)` returns only fields
that differ from that snapshot. Pass the record's `updatedAt` as `revision` so a
fresh version is recognized even when its values match an older snapshot. Supply
one `normalize` function for the editor and use `changes.normalize(value)` for
mutation values; draft detection uses that same canonical representation while
retaining raw text for actual drafts. Compare roles and permissions with
`{ setFields: ["roles", "permissions"] }` so reordering does not replace grants.
Preserve explicit clears (`null`, `false`, and empty arrays) and skip empty
updates. After a successful request, call `accept(savedValues)` and
`resetFormAfterSave(formApi, value, savedValues)` together. Here `value` is the
raw submit snapshot and `savedValues` contains the normalized values that were
saved. The helper advances the saved defaults and restores any edits made while
the request was pending, keeping them dirty for the next save. If no normalization
is needed, omit its third argument. Failed requests retain the draft and comparison
baseline. `accept` advances the comparison reference immediately, before resetting
the form can release deferred refreshes. Edit pages attach
`useSyncFormChanges(form, changes)` after `useForm`.
It synchronizes new server snapshots into unedited fields while retaining local
drafts, validation state and request errors. Refreshes received during submission
are applied when it finishes. Shared create/edit pages enable synchronization
only when editing an existing record. Key editors by record ID so drafts cannot
carry over when switching records.
Shared create/edit components pass complete creation values and the update
patch separately to `onSave`; create routes use the complete values, and edit
routes use the patch. Concurrent edits to the same field still use the server's
normal last-write behavior.

Shared [`revalidateLogic`](https://tanstack.com/form/latest/docs/framework/react/guides/dynamic-validation)
validates on the first submit and then revalidates on change. Request failures
live in `errorMap.onSubmit`, separately from schema errors in `onDynamic`, and
clear on edit/retry. Do not add duplicate field validators for the same rule.
Forms do not bind blur validation: clearing a submit error on blur can move the
footer button between pointer-down and pointer-up and swallow a retry click.
While a request error exists, `handleFieldBlur` marks blur metadata with TanStack's
`field.setMeta` instead of running blur validation; ordinary blur events use
`field.handleBlur`. Schema errors still revalidate on change.
Keep submission guards and native form associations for Enter-key submission.
Use local UI state for dialogs/success screens, URL state for DataFilter and
pagination, and direct mutations for actions with no editable fields.

Application JSX also rejects native form controls and tables in favor of the
existing components, and uses Thread UI's Card, form controls and buttons instead of
importing their lower-level shadcn counterparts. The local `client-ui/card-structure`
rule checks Card section nesting, title/description placement, form field
placement, and explicit submit buttons. It rejects nested Cards visible
in the same JSX tree, including aliased imports and explicit `.js` paths.
Portaled dialog content starts a separate boundary.
Reusable components may return Card sections without a local Card wrapper.
Inline list actions remain in `CardContent`; deciding whether an `onClick`
action applies to a row or the whole card still requires review.

The workspace menu refreshes whenever its popup mounts. It uses Apollo's
`no-cache` policy so each opening gets current membership without relying on
other queries invalidating the cache. `fetchMore` merges pages with `updateQuery`
and deduplicates workspace IDs. Its result is projected into
`SidebarAccountMenu.recentWorkspaces`; connection data and pagination remain
owned by Apollo. `maxRecentWorkspaces` explicitly includes all loaded choices
so the existing Load more action remains available. A closed menu's late requests cannot update a new opening.
Loading, initial-query retry, and pagination failures have explicit UI states.

The sidebar account menu's user row links to the personal Overview at `/user`. Its Language and Theme submenus
persist preferences in the browser, with Chinese/English and light/dark/system
options. Use `useTranslation` in rendered components so text updates when the
language changes; route metadata can use the shared i18next instance.

Thread UI implementations define their own variants and structural styles.
Badge permits palette-based color variants. Keep the shadcn CLI for registry
installation, its Tailwind stylesheet for state selectors and scroll utilities,
and the lint plugin for design checks. Application code imports components
from Thread UI. Use `Alert` for inline feedback and `Message`, `Bubble` and
`MessageScroller` for conversations. Keep message IDs stable when older
history is prepended. Give the viewport a bounded height and each scroll
button a localized accessible name.

## Generated GraphQL types

The checked-in GraphQL client types are generated from
`apps/project-manager/schema.gql`:

```bash
pnpm --filter @nest-boot/project-manager codegen
```

## Verification

Put unit specs next to their implementation. Use `web/test/integration/` for
components mounted in Vitest Browser Mode. Use [Playwright](test/e2e/README.md)
for flows that exercise the running application. Run `test:web:unit` or
`test:web:integration` to focus on one layer.

```bash
pnpm --filter @nest-boot/project-manager build
pnpm --filter @nest-boot/project-manager lint
pnpm --filter @nest-boot/project-manager test:web
pnpm --filter @nest-boot/project-manager test:e2e
```
