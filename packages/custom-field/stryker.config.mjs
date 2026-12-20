import { mutationSuite } from "../../stryker.config.mjs";

export default mutationSuite(
  [
    "src/schemas/custom-field-changes.schema.ts",
    "src/utils/describe-custom-field.util.ts",
  ],
  [
    "src/schemas/custom-field-changes.schema.spec.ts",
    "src/utils/describe-custom-field.util.spec.ts",
  ],
);
