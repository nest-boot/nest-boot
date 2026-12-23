import { mutationSuite } from "../../stryker.config.mjs";

export default mutationSuite(
  [
    "src/decorators/tenant-many-to-one.decorator.ts",
    "src/entities/base.entity.ts",
    "src/utils/create-primary-key-sql-hooks.util.ts",
    "src/utils/shared-column-owners.util.ts",
    "src/utils/build-tenant-default-sql.util.ts",
    "src/utils/with-primary-key-type.util.ts",
    "src/utils/is-uuid-property.util.ts",
    "src/utils/normalize-uuid.util.ts",
    "src/utils/normalize-where.util.ts",
    "src/utils/null-on-invalid-id.util.ts",
    "src/repositories/entity.repository.ts",
  ],
  [
    "src/decorators/tenant-many-to-one.decorator.spec.ts",
    "src/entities/base.entity.spec.ts",
    "src/utils/create-primary-key-sql-hooks.util.spec.ts",
    "src/utils/shared-column-owners.util.spec.ts",
    "src/utils/normalize-uuid.util.spec.ts",
    "src/utils/normalize-where.util.spec.ts",
    "src/utils/null-on-invalid-id.util.spec.ts",
    "src/repositories/entity.repository*.spec.ts",
  ],
);
