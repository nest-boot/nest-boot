---
"@nest-boot/metrics": minor
---

Replace the deprecated `prom-client` peer with `@prometheus-io/client@^0.16.0`. Update direct client imports, including custom metrics. The `Registry` export from `@nest-boot/metrics` now refers to the new client's class.

Upgrade cluster primaries, main threads and workers together. The [upstream IPC message prefix](https://github.com/prometheus/client_js/blob/main/CHANGELOG.md#0160---2026-08-24) changed from `prom-client:*` to `@prometheus-io/client:*`, so the two clients cannot aggregate metrics together.
