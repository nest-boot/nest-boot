# Page actions and navigation

[Project links](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/page-link-actions.tsx) keeps the parent destination, edit link, activity link and adjacent records in one header. Follow the same ownership on a members page.

- Give `Page` the title and optional description. Use `breadcrumbActions` for ancestors and `paginationActions` for adjacent records.
- Put the most important permitted action in `primaryAction`. For a destination use `{ label, render: <Link to="/members/new" /> }` with the app's router. For a dialog use `{ label, onAction: openInvite }`. Omit unavailable actions before building the header.
- Keep the current list view visible beside the filters when users need it to interpret the results. Check the narrow header with secondary commands collapsed.
- Put related page commands in `secondaryActions`. Let the header move them into overflow. Keep row commands with the row and search controls with the list.

For a custom header see [Composition](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/page.stories.tsx). The exports include `PageActions`, `PagePrimaryAction` and `PageSecondaryAction`. `PageActionProps` is a type. A standalone `PageAction` component is not exported.

Check that links retain their destinations in the overflow menu and that activating a command opens its dialog once.

## Long headings

Check the installed `PageTitle` before adding a heading. The current source
renders an `h1` for both the title prop and explicit composition. Pass text
or inline JSX, keep one primary heading and start sections at `h2`. Earlier
copies rendered `h2`, so check the DOM after updating the registry item.

Give `Page.title` or `PageTitle` the complete string. Combine identifiers with names before passing the title. The [long title example](https://github.com/xudongcc/thread-ui/blob/main/apps/docs/content/docs/layout/page.mdx#long-titles) keeps the action row stable and reveals clipped text on hover, tap or keyboard activation. A fitting title stays plain. Custom JSX retains its own interactions. Use `description` for supporting text that wraps.

Check both a narrow container and a wider one. Try Escape, tap outside, and change the title without resizing. Keep the full accessible heading, including the part after the ellipsis.

## Choose the page width

Choose [Page variants](https://github.com/xudongcc/thread-ui/blob/main/apps/docs/content/docs/layout/page.mdx) by the work the user does. Use `variant="full"` for wide comparison tables and split workspaces. Omit the variant for ordinary lists, details and overviews (64rem maximum). Use `variant="compact"` for focused settings and forms (42rem maximum). A settings page with dense, side-by-side fields may need the default width.

Keep the same variant on phones and through loading, denied access and editing. Bound a short inline form independently of its wide table. `PageLayoutSection span="full"` fills its grid and preserves the outer cap. With the default theme a compact grid stays below the 48rem split threshold. Check desktop column visibility and phone overflow using the content width after the sidebar and page padding.

## Check the rendered layout

Trace the route through shared screens and forms. `Page` provides a header and content area. Follow the app’s existing section convention, including on single-card pages. Use [PageLayout](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/page-layout.stories.tsx) to arrange sections. Put each region in a `PageLayoutSection`. Its `title` renders an `h2` above the optional `description`. Reuse a grid already supplied by a child.

Choose the narrow reading order first. Keep each column’s related content in one direct section. The [layout patterns](https://github.com/xudongcc/thread-ui/blob/main/apps/docs/content/docs/layout/page-layout.mdx) use the following combinations.

- Put the primary content and discussion in `2/3` and supporting attributes in `1/3`.
- Put a local list in `1/3` before the selected item and controls in `2/3`.
- Use `1/2` for two peers and `1/3` for three peers. Use a full section for a shared message or a standalone setup step.

Check the row and reading order on both sides of the 48rem grid threshold with the application sidebar open. A compact page stays stacked. For long lists, use a narrow selector or sheet so the selected work stays in view. Keep core detail properties ahead of long discussions on phones. Only the page grid uses this container threshold. A DataTable uses the viewport for its [list layout](list.md#adapt-the-same-rows-to-a-phone). Avoid a second breakpoint or custom grid around the sections.

The [application shell](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/layout.tsx) owns sidebar navigation. With a collapsible `LayoutSidebar`, `LayoutContent` floats the mobile drawer trigger at the bottom left. Use `toolbarAction` for a bottom-right button on both desktop and mobile. The 64px mobile header stays pinned while the page scrolls. Put essential guidance in the body because mobile hides the description. Open More for primary and secondary commands. Set a form ID on submit actions so they work from the menu portal. Avoid a second floating trigger or per-page bottom spacers. Verify the first and last controls stay reachable while scrolling, Escape closes the drawer and focus returns to the trigger.

## Group work on a canvas

Use the [Card composition example](https://github.com/xudongcc/thread-ui/blob/main/apps/docs/content/docs/layout/page-layout.mdx#group-content-with-card) when a page uses a contrasting canvas. Trace shared children first. Keep page actions, navigation and brief status feedback on the canvas. Give each independent work area one `@thread-ui/card`. Import it from the Thread UI directory. Card owns responsive padding with no `size` prop. Let `PageLayoutSection` stack sibling Cards and handle spacing.

- Put list filters, results or empty state and pagination in one `CardContent`. A standalone editor that owns a Card belongs beside the list. Use dividers for rows and inline edits within a group.
- Use `CardHeader` with `CardTitle` and optional `CardAction`, `CardContent` for fields, and `CardFooter` for form actions. Preserve the form association.
- Check the rendered tree for nested surfaces. Inspect both themes and narrow widths, including the space left when an editor or panel disappears.
