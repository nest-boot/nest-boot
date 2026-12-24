import type { S3Client } from "@aws-sdk/client-s3";

import type { TestingS3Server } from "../interfaces/testing-s3-server.interface.js";
import { loadFauxqs } from "./load-fauxqs.util.js";

type ResolvedS3Endpoint = Awaited<
  ReturnType<NonNullable<S3Client["config"]["endpoint"]>>
>;

interface StartedTestingS3Instance {
  readonly endpoint: ResolvedS3Endpoint;
  readonly stop: () => Promise<void>;
}

/**
 * Boots an isolated in-memory `fauxqs` Fastify app bound strictly to `127.0.0.1`
 * without loading standalone `FAUXQS_*` environment configuration.
 * @param bucket - S3 bucket name to pre-create.
 * @returns Loopback S3 endpoint and server stop callback.
 */
async function bootTestingS3Instance(
  bucket: string,
): Promise<StartedTestingS3Instance> {
  const { buildApp } = await loadFauxqs();
  const app = buildApp({ logger: false });
  const listenUrl = await app.listen({ port: 0, host: "127.0.0.1" });
  app.server.unref();

  try {
    const createResponse = await app.inject({
      method: "PUT",
      url: `/${encodeURIComponent(bucket)}`,
    });
    if (createResponse.statusCode !== 200) {
      throw new Error(
        `Failed to create testing S3 bucket "${bucket}" (HTTP ${String(createResponse.statusCode)}): ${createResponse.body}`,
      );
    }
    const parsed = new URL(listenUrl);
    return {
      endpoint: {
        hostname: parsed.hostname,
        path: "/",
        port: Number(parsed.port),
        protocol: parsed.protocol,
      },
      stop: async () => {
        await app.close();
      },
    };
  } catch (error) {
    await app.close();
    throw error;
  }
}

/**
 * Creates a lazy loopback `fauxqs` S3 server controller that defers socket binding
 * until module initialization or the first S3 client operation runs.
 * @param bucket - S3 bucket name to pre-create when the server starts.
 * @returns Lazy endpoint resolver and idempotent shutdown handle.
 */
export function createTestingS3Server(bucket: string): TestingS3Server {
  let instancePromise: Promise<StartedTestingS3Instance> | undefined;
  let closed = false;

  const resolveEndpoint = async (): Promise<ResolvedS3Endpoint> => {
    if (closed) {
      throw new Error("Testing S3 server has been closed.");
    }
    if (!instancePromise) {
      const starting = bootTestingS3Instance(bucket);
      instancePromise = starting;
      void starting.catch(() => {
        instancePromise = undefined;
      });
    }
    const instance = await instancePromise;
    if (closed) {
      throw new Error("Testing S3 server has been closed.");
    }
    return instance.endpoint;
  };

  const close = async (): Promise<void> => {
    if (closed) {
      return;
    }
    closed = true;
    const pending = instancePromise;
    instancePromise = undefined;
    if (!pending) {
      return;
    }
    const [settled] = await Promise.allSettled([pending]);
    if (settled.status === "fulfilled") {
      await settled.value.stop();
    }
  };

  return {
    resolveEndpoint,
    close,
  };
}
