import { mutationSuite } from "../../stryker.config.mjs";

export default mutationSuite(
  ["src/utils/decode-cursor.util.ts", "src/utils/encode-cursor.util.ts"],
  ["src/utils/decode-cursor.util.spec.ts"],
);
