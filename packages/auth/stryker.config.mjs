import { mutationSuite } from "../../stryker.config.mjs";

export default mutationSuite(
  [
    "src/core/services/auth-context.service.ts",
    "src/api-key/services/api-key-authentication.service.ts",
    "src/api-key/utils/to-api-key-record.util.ts",
    "src/api-key/utils/authorize-api-key-connection.util.ts",
    "src/api-key/types/api-key-record.type.ts",
  ],
  [
    "src/core/services/auth-context.service*.spec.ts",
    "src/core/middlewares/auth.middleware.spec.ts",
    "src/api-key/services/api-key-authentication.service.spec.ts",
    "src/api-key/utils/to-api-key-record.util.spec.ts",
    "src/api-key/utils/authorize-api-key-connection.util.spec.ts",
  ],
);
