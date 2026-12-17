---
"@nest-boot/graphql": minor
"@nest-boot/eslint": minor
"@nest-boot/auth": patch
"@nest-boot/custom-field": patch
"@nest-boot/custom-view": patch
"@nest-boot/file": patch
"@nest-boot/graphql-connection": patch
"@nest-boot/graphql-logger": patch
"@nest-boot/graphql-rate-limit": patch
"@nest-boot/job-history": patch
---

Include the GraphQL schema builder and Apollo Server driver in Nest Boot. Applications can drop `@nestjs/graphql` and `@nestjs/apollo`. Register enum definitions and extra schema roots with `GraphQLModule.forFeature({ enums, types })` or `forFeatureAsync()`. Each schema uses its own resolver graph and feature configuration. Auth registers only the catalogs needed by enabled features.
