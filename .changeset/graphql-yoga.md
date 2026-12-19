---
"@nest-boot/graphql": minor
"@nest-boot/graphql-logger": minor
"@nest-boot/graphql-rate-limit": minor
"@nest-boot/file": patch
---

Serve queries, mutations and subscriptions with GraphQL Yoga on the same Express endpoint. Yoga's SSE stream limits read-ahead when a client stalls. Remove Apollo Server, its Express adapter and server-side `graphql-sse`. Browser clients can continue using `graphql-sse` in distinct connection mode.

Replace Apollo plugin callbacks with Yoga hooks in `plugins` or singleton `@Plugin()` providers. Use `onExecute` for queries and mutations and `onSubscribe` for subscriptions. The rate limiter passes the GraphQL context directly to `getId({ req })`. Each accepted event has its own reservation and settlement. The logger hashes the document once per operation.

Use Yoga's built-in GraphiQL editor with GET for SSE subscriptions. The editor targets the current page by default. Replace `graphiql.url` with `graphiql.endpoint` and migrate the former `headers` object to `defaultHeaders: JSON.stringify(headers)` for editable defaults or `additionalHeaders: headers` for fixed headers.

Let Yoga parse requests, create the context after validation, negotiate response formats and set HTTP statuses. Clients using `application/json` should check `errors` on HTTP 200. A mutation may already have executed when the server returns HTTP 406. SSE clients should handle non-2xx responses during setup. Yoga's default CORS policy allows credentials from any origin. For cookie-based authentication, restrict origins and enforce CSRF protection before requests reach Yoga.

Preserve field paths and source locations when Yoga masks unexpected failures. Nest HTTP exceptions use the status name from `getStatus()` as the GraphQL code. Move custom domain codes to `GraphQLError.extensions.code` in resolvers or exception filters. Yoga no longer receives a status inferred from a GraphQL error code. Set `extensions.http.status` for an explicit override. Nest HTTP exceptions still supply their status before execution.

Replace `GraphQLUnauthenticatedError` and `GraphQLForbiddenError` with Nest's `UnauthorizedException` and `ForbiddenException`. Clients should expect `UNAUTHORIZED` in place of `UNAUTHENTICATED`.

Replace `GraphQLBadUserInputError` and `GraphQLTooManyRequestsError` with `GraphQLError` from `graphql`. Set `extensions.code` to `BAD_USER_INPUT` for invalid field input. For a rate-limit rejection, set `extensions.code` to `TOO_MANY_REQUESTS` and `extensions.http.status` to `429`. Custom view field errors now carry their GraphQL codes without overriding the response status.
