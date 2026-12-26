# Page actions and navigation

[Project links](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/page-link-actions.tsx) keeps the parent destination, edit link, activity link and adjacent records in one header. Follow the same ownership on a members page.

- Give `Page` the title and optional description. Use `breadcrumbActions` for ancestors and `paginationActions` for adjacent records.
- Put the most important permitted action in `primaryAction`. For a destination use `{ label, render: <Link to="/members/new" /> }` with the app's router. For a dialog use `{ label, onAction: openInvite }`. Omit unavailable actions before building the header.
- Keep the current list view visible beside the filters when users need it to interpret the results. Check the narrow header with secondary commands collapsed.

- Put related page commands in `secondaryActions`. Let the header move them into overflow. Keep row commands with the row and search controls with the list.
- Use `PageLayout` and `PageLayoutSection` for [section layouts](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/page-layout.stories.tsx). A simple page can render its content directly.

For a custom header see [Composition](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/page.stories.tsx). The exports include `PageActions`, `PagePrimaryAction` and `PageSecondaryAction`. `PageActionProps` is a type. A standalone `PageAction` component is not exported.

Check that links retain their destinations in the overflow menu and that activating a command opens its dialog once.
