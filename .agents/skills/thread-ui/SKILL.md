---
name: thread-ui
description: Build or review React screens in apps using Thread UI, the @thread-ui shadcn registry built on Base UI. Use for page actions, list filters and sorting, tables, forms, dialogs, feedback, and installing or adapting registry items. For work on the upstream registry, packages or Storybook, use thread-ui-maintainer.
---

# Build with Thread UI

Start with the user action and the existing screen closest to it. Check the project's `components.json`, aliases, installed component exports and providers. The shadcn CLI copies source into the app. Local props, translations and behavior can differ from upstream.

When implementing or adapting installed Thread UI components, use `cva()` from `class-variance-authority` for every component and styled subcomponent, including those with no variants. See [component styles](references/component-design.md#component-styles).

## Choose a starting point

- [Page and navigation](references/page.md) for the mobile sidebar, page actions, overflow and section layouts.
- [List interactions](references/list.md) for settings rows, inline choices, filtering, sorting, pagination, row actions and manual reordering.
- [Forms](references/form.md) for responsive fields, controlled values and submission.
- [Feedback](references/feedback.md) for confirmations, toast, loading, failures and empty states.
- [Component selection and installation](references/component-design.md) when a capability seems missing or local changes need to survive an update.

Use the existing Thread UI composition when it covers the interaction. Combine it with the app's shadcn primitives where needed. Keep permissions, routing, data fetching and business decisions in the app. A custom visualization can still share page actions and feedback.

Read only the relevant guides. Their links point to live Storybook source in [xudongcc/thread-ui](https://github.com/xudongcc/thread-ui). In a local checkout open the same paths under `apps/storybook/stories/`. Adapt examples to the installed version.

Verify the changed interaction through the app's type check and focused tests. Include the state transition most likely to break, such as clearing a filter after paging. For responsive controls try a narrow container and keyboard navigation. Report any upstream capability missing locally.
