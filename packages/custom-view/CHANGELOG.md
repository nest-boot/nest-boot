# @nest-boot/custom-view

## 8.1.1

### Patch Changes

- f7f07b1: Add `createDynamicEnumType()` to register a GraphQL string enum once and replace its members and descriptions before each schema build. Custom fields and saved views now reflect the current feature registrations, including removed resources. Saved view input validation uses the current members for each scope.
- Updated dependencies [93c4e7d]
- Updated dependencies [93c4e7d]
- Updated dependencies [fe4bd3f]
- Updated dependencies [265806a]
- Updated dependencies [f7f07b1]
- Updated dependencies [5436816]
- Updated dependencies [35740db]
- Updated dependencies [6bc948c]
- Updated dependencies [3edd3ee]
- Updated dependencies [764007c]
- Updated dependencies [93e3992]
  - @nest-boot/request-context@8.3.0
  - @nest-boot/auth@8.11.0
  - @nest-boot/graphql@8.3.0
  - @nest-boot/database@8.7.0
  - @nest-boot/common@8.3.0

## 8.1.0

### Minor Changes

- fdb695c: Add user and workspace saved views for opt-in GraphQL connections. Apply saved definitions with `customViewId` on matching root and nested list and count fields, intersect request criteria with saved criteria, and allow per-request sort overrides. Infer user or workspace scope from the owner declared by the resource’s tenant mixin. Use `intersectConnectionFilters` to combine additional public criteria with a coerced connection filter and validate the combined predicate against the field’s active scalar. Batch concurrent saved-view reads within the same database session and visibility scope.

### Patch Changes

- Updated dependencies [7a43577]
- Updated dependencies [a6cc986]
- Updated dependencies [6c94bda]
- Updated dependencies [211fa43]
- Updated dependencies [f486f9d]
- Updated dependencies [facfa9d]
- Updated dependencies [af39c37]
- Updated dependencies [fdb695c]
- Updated dependencies [6ed3012]
- Updated dependencies [a12cbd2]
- Updated dependencies [5fb3e30]
- Updated dependencies [a2937fc]
- Updated dependencies [3c9d9e2]
- Updated dependencies [b44809d]
- Updated dependencies [8ce7fb7]
- Updated dependencies [8ce7fb7]
- Updated dependencies [2924dea]
- Updated dependencies [b047351]
- Updated dependencies [60b0183]
- Updated dependencies [af39c37]
- Updated dependencies [2a4ca06]
- Updated dependencies [3f052af]
- Updated dependencies [bc9a1c9]
- Updated dependencies [445bc32]
- Updated dependencies [0d798eb]
- Updated dependencies [3f71adf]
- Updated dependencies [07b2bc2]
- Updated dependencies [fbd73f0]
- Updated dependencies [36e6a04]
- Updated dependencies [a4bfb22]
- Updated dependencies [8b6fe74]
- Updated dependencies [e69f217]
- Updated dependencies [5045088]
- Updated dependencies [2264791]
- Updated dependencies [9f5919e]
  - @nest-boot/auth@8.9.0
  - @nest-boot/common@8.2.0
  - @nest-boot/graphql-connection@8.4.0
  - @nest-boot/graphql@8.2.0
  - @nest-boot/database@8.6.0
  - @nest-boot/request-context@8.2.0
  - @nest-boot/validator@8.2.0
