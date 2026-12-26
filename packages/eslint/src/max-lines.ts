import type { Linter } from "eslint";

const options = { skipBlankLines: true, skipComments: true };

/** Shared line limits for source files and explicitly named test cases. */
const maxLines: Linter.Config[] = [
  {
    name: "@nest-boot/eslint/max-lines",
    rules: { "max-lines": ["error", { max: 500, ...options }] },
  },
  {
    name: "@nest-boot/eslint/max-lines/test-cases",
    files: ["**/*.{spec,spec-d,test,test-d}.{ts,tsx,mts,cts,js,jsx,mjs,cjs}"],
    rules: { "max-lines": ["error", { max: 1000, ...options }] },
  },
];

export default maxLines;
