---
"@nest-boot/database": major
"@nest-boot/graphql-connection": minor
---

Accept any string ID in repository lookups, chunk boundaries and GraphQL connection cursors. DataLoader now matches keys exactly, preserving case. Pass IDs in the format returned by the database, such as lowercase UUIDs. The repository sends strings unchanged in a plain `$in` query. A string rejected by the database can fail the entire batch and abort an active transaction.
