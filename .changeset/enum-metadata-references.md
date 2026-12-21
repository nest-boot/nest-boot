---
"@nest-boot/graphql": patch
"@nest-boot/eslint": patch
---

The recommended ESLint rules require a local TypeScript `enum` for direct calls to `describeEnumType`. Replace plain or frozen object maps with enum declarations. Dynamic enums now use Reflect metadata. TypeScript rejects object spreads of dynamic enum references in feature contributions. Share the original `createDynamicEnumType` reference across features and supply `{ type, values }` for every registration.
