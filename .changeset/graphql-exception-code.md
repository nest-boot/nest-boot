---
"@nest-boot/graphql": minor
---

Use the Nest `HttpException.errorCode` as GraphQL `extensions.code` when supplied. Exceptions without a custom code keep the HTTP status name. Structured validation errors keep `BAD_USER_INPUT` and their field details.
