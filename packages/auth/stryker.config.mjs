import { mutationSuite } from "../../stryker.config.mjs";

export default mutationSuite(
  [
    "src/queue/services/job-auth.service.ts",
    "src/queue/utils/job-authorization-headers.util.ts",
    "src/queue/utils/current-job-submitter.util.ts",
    "src/queue/utils/is-job-submitter.util.ts",
    "src/core/services/auth-context.service.ts",
    "src/core/utils/create-auth-primary-key-hook.util.ts",
    "src/api-key/services/api-key-authentication.service.ts",
    "src/api-key/utils/to-api-key-record.util.ts",
    "src/api-key/utils/get-api-key-entity.util.ts",
    "src/api-key/utils/is-current-api-key.util.ts",
    "src/common/utils/is-system-api-key.util.ts",
    "src/common/utils/is-workspace-credential.util.ts",
    "src/api-key/utils/authorize-api-key-connection.util.ts",
    "src/api-key/types/api-key-record.type.ts",
  ],
  [
    "src/queue/services/job-auth.service.spec.ts",
    "src/core/services/auth-context.service*.spec.ts",
    "src/core/utils/create-auth-primary-key-hook.util.spec.ts",
    "src/core/middlewares/auth.middleware.spec.ts",
    "src/common/utils/is-system-api-key.util.spec.ts",
    "src/api-key/services/api-key-authentication.service.spec.ts",
    "src/api-key/utils/to-api-key-record.util.spec.ts",
    "src/api-key/utils/is-current-api-key.util.spec.ts",
    "src/api-key/utils/authorize-api-key-connection.util.spec.ts",
  ],
);
