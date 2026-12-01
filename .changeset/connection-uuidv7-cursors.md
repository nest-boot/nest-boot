---
"@nest-boot/graphql-connection": minor
---

ConnectionBuilder and ConnectionManager.find now require BaseEntity. Default lists sort by descending UUID. Explicit orders use the selected field and ID as a tie-breaker. Cursors encode the ID and, when applicable, the selected sort value. Restart pagination when upgrading from an incompatible cursor.
