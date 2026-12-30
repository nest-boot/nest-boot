# Settings and SaveBar

Start with the decision the user is making. The examples here are application
components in Project Manager under `apps/project-manager/web`. Workspace
paths start in `app/_authenticated/workspaces/$workspaceSlug/`.

## Choose the action boundary

- When multiple settings share a single save, declare one `SaveBar` in the
  form owner outside the cards. The native submit button targets the
  editor's form ID. Enter and clicking Save must run the same handler.
- Independently submitted cards, such as profile and email, keep their own
  actions. A dialog keeps its controls in `DialogFooter`. A navigation row
  opens its destination. Avoid putting a Save button in the settings list.
- Use the compact page and group fields by decision. In `settings/estimates`,
  the estimation system and scoring rules have separate sections and cards.
  Hide rules when estimates are off. Keep the scale-change consequence visible
  outside the clamped description. In `settings/triage`, group intake and priority
  switches together. Disable the priority switch while intake is off and
  keep suggestion modes available in their own section. Keep the matching criterion in the row across all three modes. Switching to
  auto-apply keeps the same description and card height. Verify at phone
  width in both languages. In cycle settings, place the warning about closing
  the current cycle and removing future cycles beside the scheduling switch.
  Verify the whole warning fits in the initial phone viewport when switched off.

## Let the form own the draft

Use TanStack Form for settings. Start with `settings/use-settings-form.ts`
for workspace settings and `settings/general/page.tsx` for revisioned records.
Pair `<form id={form.formId} onSubmit={form.onSubmit}>` with `<SaveBar form={form} />` from
`components/form/save-bar.tsx`. The wrapper uses Thread UI’s `useSaveBar` to
share change detection and pending state with the navigation guard. Configure
`hooks/use-page-form.ts` with `changes` for normalized writes, `writable` for
permissions and `saveAction` for special labels or destructive actions.
TanStack Form handles reset. Keep the mutation in the owner and responsive
styling in Thread UI.

1. Compare normalized values with the saved baseline using the same function
   that prepares the update. A field touched and restored leaves no change.
   Keep explicit clears such as false and zero. Exclude hidden or locked
   fields from writes. Disabling scheduling preserves the saved schedule.
2. Show **放弃更改 / Discard** and **保存 / Save** only for a writable, changed
   form. Discard resets the form and errors without a mutation. Use a specific
   label for an operation such as disabling cycles. Apply permissions to the
   inputs as well as the actions.
3. Use `submitForm` for one submission path. Block repeat submission and
   discard while pending. If a field stays editable during a write, preserve
   later changes with `resetFormAfterSave`. Show a localized error near the
   affected form on failure. After success retry only a failed read.
4. Protect navigation with `useUnsavedChanges`, including browser unload.
   A same-page filter change can keep the editor mounted. An accepted save
   that changes the URL must reach its destination without a discard prompt.

Exercise reversion, discard, failed submission, retry, cancellation of Back,
successful navigation, refresh failure and read-only entry. Assert visible
state and the outgoing payload. See `web/test/e2e/save-bar.spec.ts`,
`web/test/e2e/settings.spec.ts` and `web/test/e2e/form-changes.spec.ts` in the app. Check the
read-only to writable transition with a real member in
`web/test/e2e/workspace-invitation.spec.ts`.

## Verify where the bar appears

Shopify's [forms guide](https://shopify.dev/docs/apps/design/user-experience/forms)
shows the contextual bar at the top of the admin. Testing the current
[Save Bar](https://shopify.dev/docs/api/app-home/latest/app-bridge-web-components/save-bar)
requires App Bridge in a configured Shopify app. A standalone Polaris React
`ContextualSaveBar` demo only verifies the legacy component.

In Project Manager, `LayoutTopOverlay` in `components/thread-ui/layout/index.tsx`
portals the bar into the main pane above its scroll viewport. The form and
navigation stay mounted. Reuse the existing mobile navigation breakpoint.

- On desktop, center the floating pill within the main pane. Check the top
  offset and center after scrolling and collapsing the sidebar. Keep pointer
  access outside the pill. The overlay can cover part of the title. Leave
  the normal title width and overflow behavior unchanged.
- On mobile, cover the page header edge to edge without moving the form.
  Keep the covered back button out of the tab order and the bottom toolbar
  available. Align the actions with the toolbar at 16px plus safe-area
  insets. Shift+Tab back to a field near the top and check its bounds
  against the bar. Verify that choosing a drawer destination protects the draft.
  Give the × and ✓ buttons localized accessible names, including
  the specific action for a destructive save.
- Exercise both widths with a dirty form. Verify that scrolling leaves the
  actions visible and switching widths preserves edits and the form target.
  Check that an open menu or confirmation stays above the bar.

Use `ListSelect` with up/down chevrons for an in-place choice. Keep the
directional chevron on `ListItemValue` for links. Verify keyboard opening
and the accessible description on the combobox. Exercise a long time zone
at phone width. Keep ordinary `Select` fields in the form and avoid styling
`ListItem.actions` based on the internal markup of a particular control.
