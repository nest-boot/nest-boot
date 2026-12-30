import { mutationSuite } from "../../stryker.config.mjs";

export default mutationSuite(
  [
    "src/jobs/base.job.ts",
    "src/schemas/job-headers.schema.ts",
    "src/utils/capture-job-headers.util.ts",
    "src/utils/job-authorization-headers.util.ts",
    "src/utils/protect-job.util.ts",
    "src/utils/register-job-authorization.util.ts",
    "src/utils/run-in-queue-context.util.ts",
    "src/utils/verify-job.util.ts",
  ],
  [
    "src/jobs/base.job.spec.ts",
    "src/schemas/job-headers.schema.spec.ts",
    "src/utils/run-in-queue-context.util.spec.ts",
  ],
);
