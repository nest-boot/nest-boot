import { OWNED_TESTING_S3_SERVER } from "../file.constants.js";
import type { TestingS3Server } from "../interfaces/testing-s3-server.interface.js";

interface OwnedTestingS3Target {
  [OWNED_TESTING_S3_SERVER]?: TestingS3Server;
}

/**
 * Starts any module-owned testing S3 server attached to `target` during module init.
 * @param target - Resolved file module options object.
 */
export async function ensureOwnedTestingS3Server(
  target: unknown,
): Promise<void> {
  if (typeof target !== "object" || target === null) {
    return;
  }
  const server = (target as OwnedTestingS3Target)[OWNED_TESTING_S3_SERVER];
  if (server && typeof server.resolveEndpoint === "function") {
    await server.resolveEndpoint();
  }
}
