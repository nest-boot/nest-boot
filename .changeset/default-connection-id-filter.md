---
"@nest-boot/graphql-connection": minor
---

Enable `id` filtering by default for connection lists and counts. Use `filter.id` for one ID, `filter.id.$in` for multiple IDs, or `id:…` in a search expression. Keyword search and ordering are unchanged. Register `id` with `filterable: false` to opt out.
