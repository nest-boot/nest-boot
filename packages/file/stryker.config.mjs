import { mutationSuite } from "../../stryker.config.mjs";

export default mutationSuite(
  [
    "src/utils/file-key-segment.util.ts",
    "src/utils/is-permanent-file-key.util.ts",
  ],
  ["src/utils/is-permanent-file-key.util.spec.ts"],
);
