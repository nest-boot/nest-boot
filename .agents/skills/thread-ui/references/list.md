# Search, sort and page a list

Start with the [orders screen](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/layout-orders.tsx) for local filtering and table composition. For server data, apply the criteria to the full query before pagination.

1. Give `DataFilter` one controlled `value` containing `query`, `filter` and optional `orderBy`. Handle its `onChange` as a single update. If a route owns the criteria, derive the control and request from that route.
2. Declare [fields](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/data-filter.tsx) with the operators supported by the data source. For search and sort alone pass `filters={[]}`. Reserve `ComplexFilter` for nested condition groups.
3. Use the [Sort story](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/data-filter.stories.tsx) for `sort.options`. Each allowed pair has `field`, `direction`, `fieldLabel` and `directionLabel`. The selected `value.orderBy` carries only `field` and `direction`. Avoid a second sort dropdown or independent state.
4. Reset the page or cursor when criteria change. Clearing search and filters can keep the chosen order with `{ ...value, query: "", filter: {} }`. Preserve all criteria on next and previous.
5. For rows and columns use `DataTable` with `createDataTableColumnHelper` and [pagination callbacks](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/data-table-pagination.tsx). A timeline or board can consume the same criteria and render its own body.

When the URL selects a value outside the loaded options, keep its ID in the criteria. Check the installed select field for [`resolveSelectedOptions`](https://github.com/xudongcc/thread-ui/blob/main/components/data-filter/types/data-filter-item-select-props.ts). Supply missing labels by ID and leave ordinary option paging independent. Reload with a page-two selection and check the collapsed tag before opening the menu.

For a customized boolean field, select `false`, close the editor and reopen it. Verify the editor and collapsed tag show the same localized label and the request still carries `false`. Clearing should remove the condition. Preserve numeric `0` the same way.

Test changing direction on page two, clearing filters and navigating back. Check the request and visible records together. For drag ordering, show move controls only when the view actually displays manual order.
