import { mutationSuite } from "../../stryker.config.mjs";

export default mutationSuite(
  ["src/core/services/auth-context.service.ts"],
  [
    "src/core/services/auth-context.service*.spec.ts",
    "src/core/middlewares/auth.middleware.spec.ts",
  ],
);
