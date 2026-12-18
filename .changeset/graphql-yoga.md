---
"@nest-boot/graphql": minor
"@nest-boot/graphql-logger": minor
"@nest-boot/graphql-rate-limit": minor
"@nest-boot/file": patch
---

Serve queries, mutations and subscriptions with GraphQL Yoga on the same Express endpoint. Yoga's SSE stream limits read-ahead when a client stalls. Remove Apollo Server, its Express adapter and server-side `graphql-sse`. Browser clients can continue using `graphql-sse` in distinct connection mode.

Replace Apollo plugin callbacks with Yoga hooks in `plugins` or singleton `@Plugin()` providers. Use `onExecute` for queries and mutations and `onSubscribe` for subscriptions. The rate limiter passes the GraphQL context directly to `getId({ req })`. Each accepted event has its own reservation and settlement. The logger hashes the document once per operation.
