---
"@nest-boot/tanstack-start": minor
---

Host TanStack Start on the Nest Express server after registered backend routes with Vite development middleware, built assets, streaming SSR and access to Nest Boot's HTTP request context from server functions.

The host mounts the web handler internally after controller and GraphQL registration and before Nest's default 404. It obtains the HTTP request context through `@nest-boot/request-context`.
