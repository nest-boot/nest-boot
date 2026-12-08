# nest-boot/test-layout

📝 Enforce test and type-test file naming, test/ directory placement, and adjacent implementation stems.

💼 This rule is enabled in the ✅ `recommended` config.

<!-- end auto-generated rule header -->

Enforces uniform test file naming suffixes, directory tiers, and colocated stem conventions:

- Disallows `*.test.*`, `*.e2e-spec.*`, `*.test-d.*`, and `*.type-test.*` in favor of `*.spec.*` (runtime tests) and `*.spec-d.*` (type tests).
- Files invoking Vitest suite or test registration APIs (`describe`, `it`, `test`, `suite`) at the top level must be named `*.spec.*`; non-spec files calling `expectTypeOf` or `assertType` must be named `*.spec-d.*`.
- `*.spec.*` and `*.spec-d.*` files inside `test/` must be placed in `test/integration/` or `test/e2e/` (customizable via the `testDirectories` option); helper utilities and fixture files under `test/` are unrestricted.
- `*.spec.*` and `*.spec-d.*` files outside `test/` must share their filename stem with an adjacent implementation file (`.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`, or `.json`), supporting `foo.spec.*` / `foo.<topic>.spec.*` and `foo.spec-d.*` / `foo.<topic>.spec-d.*` where `<topic>` is a single `kebab-case` segment without dots.

## Options

<!-- begin auto-generated rule options list -->

| Name              | Description                                                                             | Type     |
| :---------------- | :-------------------------------------------------------------------------------------- | :------- |
| `testDirectories` | Subdirectories allowed directly under test/ for non-colocated test and type-test files. | String[] |

<!-- end auto-generated rule options list -->

```js
{
  rules: {
    "nest-boot/test-layout": [
      "error",
      {
        testDirectories: ["integration", "e2e"],
      },
    ],
  },
}
```

## Examples

### Incorrect

```ts
// File: src/rules/index.test.ts
describe("rules", () => {});
```

```ts
// File: test/rules.spec.ts
describe("rules", () => {});
```

```ts
// File: src/rules/orphan.spec.ts
describe("orphan", () => {});
```

```ts
// File: src/rules/misnamed.ts
describe("misnamed", () => {});
```

### Correct

```ts
// File: src/rules/index.spec.ts
describe("rules", () => {});
```

```ts
// File: src/rules/index.extra.spec.ts
describe("rules extra", () => {});
```

```ts
// File: test/integration/plugin.spec.ts
describe("plugin integration", () => {});
```

```ts
// File: test/fixtures/helper.ts
export function createHelper() {
  return {};
}
```
