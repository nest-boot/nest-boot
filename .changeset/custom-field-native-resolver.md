---
"@nest-boot/custom-field": major
"@nest-boot/graphql": minor
---

Register the custom field definition resolver as a native Nest provider when a domain registers owners with `CustomFieldModule.forFeature([Owner])`. The feature module also exports `CustomFieldService`, so domains can remove the additional bare import.

Build the owner enum separately for each application's executable GraphQL schema and generated SDL. Feature modules can contribute schema transforms with the `GRAPHQL_SCHEMA_TRANSFORM` provider token.
