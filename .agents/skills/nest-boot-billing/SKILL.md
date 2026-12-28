---
name: nest-boot-billing
description: Configure workspace-scoped subscription billing, multi-driver payment gateways (Stripe and Waffo Pancake), BullMQ webhook pipelines, and atomic BIGINT FEFO Credits wallets with @nest-boot/billing, @nest-boot/billing-stripe, and @nest-boot/billing-waffo-pancake in Nest Boot v8. Use when setting up BillingModule.forRoot / forRootAsync, registering singleton BillingDriver modules, modeling plan and top-up catalogs, verifying raw-body webhooks, mapping CASL permissions on BillingWallet / BillingOrder / BillingSubscription, or deducting/granting/adjusting workspace Credits via BillingCreditService.
---

# Nest Boot workspace billing and Credits ledger

## Configure modules and drivers

- Enable `rawBody: true` on `NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true })` so `POST /billing/webhooks/:driver` verifies cryptographic signatures against unparsed bytes (capped at `1 MiB` by default via `webhookController.maxBodyBytes`).
- Call `BillingModule.forRoot` or `forRootAsync` once in `AppModule` alongside one or more driver modules (`BillingStripeModule.forRoot*`, `BillingWaffoPancakeModule.forRoot*`, or custom `@Injectable()` subclasses of `BillingDriver`). Import static `BillingModule` in feature modules to inject `BillingCreditService`, `BillingSubscriptionService`, `BillingCheckoutService`, `BillingCatalogService`, or `BillingService`.
- Keep every `BillingDriver` subclass singleton-scoped with singleton dependencies. `BillingDriverRegistry` discovers drivers exclusively through `DiscoveryService` at startup and throws immediately on duplicate names, `Scope.REQUEST`, `Scope.TRANSIENT`, or request-tainted dependency trees.
- Run `nb queue start --queue billing` and `nb queue start --queue schedule` so `ProcessBillingWebhookProcessor` fulfills verified webhook events and `BillingCreditExpirationScheduler` writes off expired `BillingCreditGrant` buckets hourly.

## Preserve subscription and Credits boundaries

- Keep value flow strictly one-way: providers (Stripe / Waffo Pancake) own recurring billing, retries, tax/invoicing, and period renewals; active/renewed cycles grant included Credits into the workspace wallet, and one-time top-up packs grant expiring Credits (`365` days by default, or `null` for non-expiring). Never spend wallet Credits to purchase or renew a subscription.
- Store and pass Credit amounts in atomic `BIGINT` units (`credit.scale = 6` by default, `1 Credit = 1_000_000n`). Convert display numbers or decimal strings with `billingCatalogService.toAtomic(amount)` (`toAtomicCredits`) and format with `formatAtomic` (`formatAtomicCredits`).
- For streaming AI or metered API calls, preflight with `billingCreditService.assertSufficientCredits(workspaceId, minAtomic)` before work starts, then call `billingCreditService.consume({ workspaceId, amount, idempotencyKey, actor })` (`allowOverdraft: true` by default absorbs slight post-stream overruns on the next grant). Pass `allowOverdraft: false` for fixed-cost synchronous debits. Use `grant` for programmatic rewards and `adjust` for signed `ADJUST` administrative corrections.
- Gate feature flags and plan entitlements with `billingSubscriptionService.hasFeature(workspaceId, "ai_agent")` or `hasActivePlan(workspaceId, "pro_monthly")`.

## Enforce CASL and PostgreSQL RLS

- All six tables (`BillingWallet`, `BillingCustomer`, `BillingOrder`, `BillingSubscription`, `BillingCreditGrant`, `BillingCreditTransaction`) compose `mixinWorkspace(BaseEntity)` (`app.auth.workspace.id`), with restrictive RLS policies blocking `DELETE` on `BillingWallet` and blocking `UPDATE` / `DELETE` on `BillingCreditTransaction`. Generate and run `nb database migration:create` / `up` after adding `BillingModule`.
- Map tenant permissions in `AuthModule` `buildAbility`: grant `read` on `BillingWallet`, `BillingOrder`, `BillingSubscription`, `BillingCreditGrant`, and `BillingCreditTransaction` for billing readers, and grant `["read", "write", "create", "update", "delete"]` on `BillingOrder` and `BillingSubscription` for billing admins (`billingSubscriptionCheckoutCreate`, `billingTopUpCheckoutCreate`, `billingCustomTopUpCheckoutCreate`, `billingPortalSessionCreate`, `billingPlanChangeSessionCreate`, `billingSubscriptionCancel`, `billingSubscriptionResume`).

## References

- [Module Wiring, Catalogs, Custom Drivers, Credits Usage & GraphQL Operations](references/catalog-ledger-and-webhooks.md)
