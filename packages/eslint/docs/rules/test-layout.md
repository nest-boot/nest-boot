# nest-boot/test-layout

📝 Enforce test and type-test file naming, test/ directory placement, and adjacent implementation stems.

💼 This rule is enabled in the ✅ `recommended` config.

<!-- end auto-generated rule header -->

统一约束测试文件的后缀命名、分层目录和就近共置约定：

- 禁止使用 `*.test.*`、`*.e2e-spec.*`、`*.test-d.*` 和 `*.type-test.*`，统一使用 `*.spec.*`（运行时测试）与 `*.spec-d.*`（类型测试）。
- 顶层调用 Vitest 测试注册接口（`describe`、`it`、`test`、`suite`）的文件必须命名为 `*.spec.*`；调用 `expectTypeOf` 或 `assertType` 的非测试后缀文件必须命名为 `*.spec-d.*`。
- 位于 `test/` 目录下的 `*.spec.*` 与 `*.spec-d.*` 文件必须存放在 `test/integration/` 或 `test/e2e/`（可通过 `testDirectories` 选项自定义）中；`test/` 下的辅助工具与 fixture 文件不受此限制。
- 位于 `test/` 目录之外的 `*.spec.*` 与 `*.spec-d.*` 文件必须与同目录下的实现文件（`.ts`、`.tsx`、`.mts`、`.cts`、`.js`、`.jsx`、`.mjs`、`.cjs` 或 `.json`）共享文件名 stem（支持 `foo.spec.*`、`foo.<topic>.spec.*` 与 `foo.spec-d.*`、`foo.<topic>.spec-d.*`，其中 `<topic>` 为不含 `.` 的单段 `kebab-case`）。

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
