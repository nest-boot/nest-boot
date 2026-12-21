import { mutationSuite } from "../../stryker.config.mjs";

export default mutationSuite(
  [
    "src/connection-query-builder.ts",
    "src/utils/decode-cursor.util.ts",
    "src/utils/encode-cursor.util.ts",
  ],
  [
    "src/connection-query-builder*.spec.ts",
    "src/utils/decode-cursor.util.spec.ts",
  ],
);
