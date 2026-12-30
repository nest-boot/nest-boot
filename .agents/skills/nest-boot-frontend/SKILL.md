---
name: nest-boot-frontend
description: Build or review React frontends for Nest Boot apps based on Project Manager. Use for TanStack Start and Router navigation, TanStack Form and SaveBar, button copy, accessible lists, Apollo GraphQL connections, workspace permissions, Thread UI integration, polling, draft preservation and mutation recovery. For standalone component composition or registry installation use thread-ui.
---

# Nest Boot frontends

Start with a user action and the nearest working screen in the target app. Trace the route, variables, workspace, permission and visible result. For a GraphQL change, trace the server field through the generated client to the screen. For translations, check the [namespace map and Chinese terminology](https://github.com/nest-boot/nest-boot/tree/main/apps/project-manager#translations) and the app’s supported locales. Check installed component exports and generated GraphQL types. The [Project Manager client](https://github.com/nest-boot/nest-boot/tree/main/apps/project-manager/web) illustrates these choices. Adapt paths, provider names and API capabilities to the consuming project.

- [Lists and details](references/lists.md) covers page widths and sections, controlled filters, table actions, manual ordering, cursor changes and return links.
- [Button copy](references/button-copy.md) covers Chinese and English action labels, shared create and edit forms, and accessible names for repeated actions.
- [Settings and SaveBar](references/settings.md) covers TanStack Form, effective changes, discard, leave confirmation, read-only controls and important consequences on small screens.
- [Forms and writes](references/writes.md) covers permissions, polling during edits, pending dialogs, uploads and recovery after a successful write.

For component selection, slots or shadcn installation, use the companion [thread-ui skill](https://github.com/xudongcc/thread-ui/tree/main/.agents/skills/thread-ui) when available. It can be installed separately. For a change to server connection fields or authorization, follow the app's GraphQL and auth guidance as well.

In Project Manager, compose each business page with `Page`, one `PageLayout` and one or more `PageLayoutSection` children, including single-card lists. Check the rendered component tree before adding a layout. Shared forms and screens may already provide it.

Follow the [field label guide](https://github.com/nest-boot/nest-boot/blob/main/apps/project-manager/web/README.md#field-labels). Omit a resource name when the heading identifies it. Keep the qualifier when it distinguishes fields. Share the same term across editors, table headers, filters and sorting. In Project Manager, `common:field.estimate` labels the story point field and `issue:estimate.points` formats its numeric value. Use the destination title for navigation and keep application keys outside `thread-ui`. Verify the nearest layout loads the namespace before route metadata reads it.

## Check the integration

1. Identify the current actor and workspace before running queries, including counts, option lookups and retries. Use the app's ability checks for interactive controls. Verify server authorization separately.
2. Let the route own shareable state, the query own server results and the editor own the draft. Reuse existing helpers where the contracts match.
3. Exercise the failure or transition that motivated the change. Assert the visible result and the outgoing request. Check localized labels, keyboard access and the narrow layout for changed controls.

In this repository work from `apps/project-manager`. Run `pnpm codegen` after editing GraphQL documents, then `pnpm typecheck`, `pnpm lint` and `pnpm test:web`. Use `pnpm test:web:unit` for logic beside its implementation and `pnpm test:web:integration` for mounted components in `web/test/integration/`. For full-stack flows, run the relevant Playwright spec, e.g. `pnpm test:e2e web/test/e2e/workspace-interactions.spec.ts`. In another application use its own commands and fixtures.
