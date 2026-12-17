---
name: nest-boot-i18n
description: Configure and troubleshoot @nest-boot/i18n in Nest Boot v8, including request and worker language selection, shared locales with Vite, and i18next-cli extraction of dynamic translation keys. For GraphQL error code mapping, use nest-boot-graphql.
---

# Nest Boot internationalization

## Choose the translation context

- Register `I18nModule.forRoot()` once in the application root. With i18next 27, configure `languages`, `namespaces`, `fallbackLanguage` and `defaultNamespace`. The lists default to `["en"]` and `["common"]`. Each omitted default uses the first item of its list. Include every namespace used by synchronous server translations.
- In an HTTP or GraphQL request, `t()` from `@nest-boot/i18n` reads the detected language from `RequestContext`. The middleware checks the `lng` query parameter, the `i18next` cookie, then `Accept-Language`. Test concurrent requests in different languages without changing the application instance's language.
- For mail, notifications and exports, use the recipient's locale, for example `t("mail:subject", { lng: recipient.language })`. Command and queue contexts resolve the application through their `ModuleRef`. Supply `{ moduleRef }` when creating a standalone `RequestContext.run()` that needs Nest translations.
- Outside an application context, the helper falls back to i18next's default instance. During startup use `app.get(I18N)`, or import static `I18nModule` in the feature module and inject the application instance with `@InjectI18n()`.

## Share resources and deploy

Nest reads `locales/<language>/<namespace>.json` from the process working directory at runtime. Deploy `locales/` beside `dist/` and start both the CLI and server from the app root. For a missing translation, check the working directory, exact language directory and preloaded namespace.

Project Manager loads shared resources through Vite dynamic imports in the browser. Keep shared content public. Check route namespace loading and the outgoing language header when the UI and API disagree. Test both a configured regional locale and a regional request that falls back to its base language.

## Preserve dynamic keys during extraction

Prefer literal `t()` calls for fixed messages. Keep mappings that select text based on business logic. When a key follows a naming rule, derive exact `extract.preservePatterns` entries from the same enum or field list and key builder as the application. Keep automatic removal enabled. In Project Manager, `authPermissionValues` and `getPermissionOption()` supply each permission's name and description keys. Regenerate GraphQL types after changing permissions.

Preservation only protects existing translations. Add missing values in each locale and verify the rendered text. From the consuming app, preview `pnpm exec i18next-cli status --unused` and `pnpm exec i18next-cli extract --dry-run`. Check that active keys survive and a removed enum member loses protection. Review the locale diff before applying broad cleanup.
