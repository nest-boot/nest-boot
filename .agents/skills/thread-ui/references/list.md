# Choose a list

Use [List](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/list.stories.tsx) for short groups of settings, navigation or information. Install `@thread-ui/list` for the rows and inline choices. Install `@thread-ui/card` separately when the page needs a card. Wrap a standalone group in `<Card flush><List ... /></Card>` to keep row highlights flush with the edges. Render List directly in an existing container. Remove the old List `variant` prop when migrating. Give the list an accessible name. Use `items` with stable IDs or compose `ListItem` children.

- Render a link row with `ListItemValue` in `actions` for a summary and directional chevron.
- Use `ListSelect` for an in-place choice. Keep the value and save handler in the parent form. Check keyboard selection and focus after Escape.
- Place a labeled switch in the `actions` of a plain row. Avoid nesting controls inside a link or picker.
- Titles and descriptions each truncate to one line. Give each destructive operation a separate Card with a full description and a right-aligned footer action.

## Search, sort and page a list

Start with the [orders screen](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/layout-orders.tsx) for local filtering and table composition. For server data, apply the criteria to the full query before pagination.

1. Give `DataFilter` one controlled `value` containing `query`, `filter`, optional `orderBy` and optional `columns`. Handle its `onChange` as a single update. If a route owns the criteria, derive the control and request from that route.
2. Declare [fields](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/data-filter.tsx) with the operators supported by the data source. For search and sort alone pass `filters={[]}`. Reserve `ComplexFilter` for nested condition groups.
3. Use the [Sort story](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/data-filter.stories.tsx) for `sort.options`. Each allowed pair has `field`, `direction`, `fieldLabel` and `directionLabel`. The selected `value.orderBy` carries only `field` and `direction`. Avoid a second sort dropdown or independent state.
4. Reset the page or cursor when criteria change. Clearing search and filters can keep the chosen order with `{ ...value, query: "", filter: {} }`. Preserve all criteria on next and previous.
5. For rows and columns use `DataTable` with `createDataTableColumnHelper` and [pagination callbacks](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/data-table-pagination.tsx). A timeline or board can consume the same criteria and render its own body.

For [saved views](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/data-filter-views.tsx), check that the installed `DataFilterProps` exports `views`. Put read-only defaults in `views.presets` and saved views in `views.items`. Apply the selected ID and value together in `onSelect` and keep temporary edits in `onChange`. Store ordered optional column IDs in `value.columns`. Pass `sort` and `columns` separately. Duplicate uses the saved value and Save as new uses the edited value. Keep persistence and access decisions in the app. Test a rejected save and a read-only shared view.

Use `@thread-ui/use-data-view` to share `filterProps` and `tableProps` across a cursor-paginated list. Pass `request`, forward its abort signal, and return data and pageInfo. Provide `requestCount` only for a separate count. Include user and resource identity in `scopeKey`. Keep URL handling and view storage in the app. Verify that paging reuses a separate count and changing the filter returns to page one.

When the URL selects a value outside the loaded options, keep its ID in the criteria. Check the installed select field for [`resolveSelectedOptions`](https://github.com/xudongcc/thread-ui/blob/main/components/data-filter/types/data-filter-item-select-props.ts). Supply missing labels by ID and leave ordinary option paging independent. Reload with a page-two selection and check the collapsed tag before opening the menu.

For a customized boolean field, select `false`, close the editor and reopen it. Verify the editor and collapsed tag show the same localized label and the request still carries `false`. Clearing should remove the condition. Preserve numeric `0` the same way.

Test changing direction on page two, clearing filters and navigating back. Check the request and visible records together.

## Row commands and ordering

Use [rowActions](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/data-table-row-actions.tsx) for commands such as edit or archive. The table supplies an overflow menu, pinned in table mode. Omit the prop when no rows have commands. Keep direct interactions such as a drag handle in a column. Check the first visible fields beside the menu on a phone and the last column with all optional columns enabled on desktop.

For manual ordering, check the installed [table props](https://github.com/xudongcc/thread-ui/blob/main/components/data-table/types.ts). Where available, `onRowDragOver(event, row)` and `onRowDrop(event, row)` give the target row's `id`, `index` and `original`. Track the source by stable ID. Call `preventDefault()` on drag over for accepted targets. Use `event.currentTarget` for row bounds even when the pointer is over a nested cell. The app decides placement and persists the move. Provide keyboard-accessible move buttons and hide reorder controls under other sorts.

## Adapt the same rows to a phone

Check the installed [DataTable types](https://github.com/xudongcc/thread-ui/blob/main/components/data-table/types.ts) first. With `variant="auto"` the viewport switches between rows and list items below 48rem. `variant="list"` always uses list items. Reuse one set of columns, IDs, actions, filtering and pagination. Assign `listSlot: "title"` to the main link. Other columns default to `field` with the header beside the value. Row actions sit on the title line. Pass a formatted count in `summary` to share the footer with `pagination`. Keep sort controls in `DataFilter`. Keep drafts outside cells that remount during a switch.

Follow the [browser test](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/tests/data-table-layout.test.tsx) through a viewport round trip and check a narrow panel on desktop separately. Verify the menu does not activate row navigation.
