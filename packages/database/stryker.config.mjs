import { mutationSuite } from "../../stryker.config.mjs";

export default mutationSuite(
  [
    "src/entities/base.entity.ts",
    "src/utils/primary-key-discovery.util.ts",
    "src/utils/entity-primary-key.util.ts",
    "src/utils/null-on-invalid-id.util.ts",
    "src/repositories/entity.repository.ts",
  ],
  [
    "src/entities/base.entity.spec.ts",
    "src/utils/primary-key-discovery.util.spec.ts",
    "src/utils/null-on-invalid-id.util.spec.ts",
    "src/repositories/entity.repository*.spec.ts",
  ],
);
