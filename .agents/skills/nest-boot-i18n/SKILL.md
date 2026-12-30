---
name: nest-boot-i18n
description: Configure and troubleshoot @nest-boot/i18n in Nest Boot v8, including request and worker language selection, shared locales with Vite, and i18next-cli extraction of dynamic translation keys. For GraphQL error code mapping, use nest-boot-graphql.
---

# Nest Boot internationalization

## Choose the translation context

Configure `I18nModule.forRoot` with all server languages and namespaces (defaults `["en"]` and `["common"]`). The first entries supply `fallbackLanguage` and `defaultNamespace` unless overridden.

- HTTP and GraphQL `t()` uses request language from `lng`, the `i18next` cookie, then `Accept-Language`. Verify concurrent languages without changing the application instance.
- Read the negotiated language with `RequestContext.getLanguage()`. Use `RequestContext.setLanguage("zh")` to override it within an active context.
- For mail, jobs and exports, pass the recipient's language, e.g. `t("mail:subject", { lng: recipient.language })`. Commands and queue workers provide `ModuleRef`. For a standalone worker, use `RequestContext.run(send, { type: "queue", moduleRef: app.get(ModuleRef) })`.
- Outside application context the helper uses the default i18next instance. Use `app.get(I18N)` or `@InjectI18n()` for app-specific startup translations.

## Share resources and deploy

Ship `locales/<language>/<namespace>.json` beside `dist/`. Start the server and CLI from the app root because Nest reads resources from the working directory. Vite imports the shared files for the browser, so keep them public. Check namespace loading, regional fallback and request headers when UI and API disagree.

## Choose the message owner

Use a domain namespace when the wording belongs to a feature and a nested group for related actions. Reuse a common label when the meaning is identical across screens. Project Manager uses `common:trash.move` for both actions and distinct `issue:trash.description` and `project:trash.description` messages. Follow its [namespace map](https://github.com/nest-boot/nest-boot/tree/main/apps/project-manager#translations) for casing, terminology and loading. Run `pnpm i18next:check` from the app after changing calls and catalogs.

## Preserve dynamic keys during extraction

Use literal calls for fixed messages. The extractor cannot infer concrete keys from `t(option.name)`. Keep automatic deletion enabled. Derive exact `extract.preservePatterns` from the same values and key builder as the application. In Project Manager, regenerate GraphQL types and preserve both `name` and `description` from `getPermissionOption(value)` for each generated `Permission` value. Invitation errors cover every `WorkspaceInvitationStatus` except `PENDING`.

Preservation only protects existing keys. In Project Manager, run `pnpm test:web:unit web/lib/i18n.spec.ts web/lib/permissions.spec.ts` to check raw catalogs for missing or blank dynamic messages without fallback. Add translations in every locale. Preview `pnpm exec i18next-cli status --unused` and `pnpm exec i18next-cli extract --dry-run`. Verify active keys survive, removed members lose protection and the UI renders translated text.
