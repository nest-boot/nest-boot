import { mutationSuite } from "../../stryker.config.mjs";

export default mutationSuite(
  ["src/file.module.ts", "src/utils/is-permanent-file-key.util.ts"],
  ["src/file.module.spec.ts", "src/utils/is-permanent-file-key.util.spec.ts"],
);
