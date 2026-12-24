import { HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";

import { createTestingS3Server } from "./create-testing-s3-server.util.js";

describe("createTestingS3Server", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock("./load-fauxqs.util.js");
    vi.resetModules();
  });

  it("defers socket binding until resolveEndpoint, binds strictly to 127.0.0.1, ignores FAUXQS_INIT, and closes idempotently", async () => {
    vi.stubEnv("FAUXQS_INIT", "/nonexistent/fauxqs-init.json");
    const testingServer = createTestingS3Server("testing");

    const [firstEndpoint, secondEndpoint] = await Promise.all([
      testingServer.resolveEndpoint(),
      testingServer.resolveEndpoint(),
    ]);
    expect(firstEndpoint).toEqual(secondEndpoint);
    expect(firstEndpoint.hostname).toBe("127.0.0.1");
    expect(firstEndpoint.protocol).toBe("http:");
    expect(firstEndpoint.port).toEqual(expect.any(Number));

    const client = new S3Client({
      endpoint: testingServer.resolveEndpoint,
      region: "us-east-1",
      forcePathStyle: true,
      credentials: { accessKeyId: "testing", secretAccessKey: "testing" },
    });

    try {
      await expect(
        client.send(new HeadBucketCommand({ Bucket: "testing" })),
      ).resolves.toBeDefined();
    } finally {
      client.destroy();
      await testingServer.close();
      await testingServer.close();
    }

    await expect(testingServer.resolveEndpoint()).rejects.toThrow(
      "Testing S3 server has been closed.",
    );
  });

  it("closes cleanly when never started and rejects subsequent resolveEndpoint calls", async () => {
    const testingServer = createTestingS3Server("testing");
    await expect(testingServer.close()).resolves.toBeUndefined();
    await expect(testingServer.resolveEndpoint()).rejects.toThrow(
      "Testing S3 server has been closed.",
    );
  });

  it("closes the Fastify app and rejects when bucket creation fails", async () => {
    const testingServer = createTestingS3Server("INVALID_UPPERCASE_BUCKET");

    await expect(testingServer.resolveEndpoint()).rejects.toThrow(
      'Failed to create testing S3 bucket "INVALID_UPPERCASE_BUCKET"',
    );
    await expect(testingServer.close()).resolves.toBeUndefined();
  });

  it("stops an in-flight startup when close() runs before boot completes", async () => {
    let releaseBoot: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      releaseBoot = resolve;
    });
    const closeSpy = vi.fn(() => Promise.resolve());

    vi.resetModules();
    vi.doMock("./load-fauxqs.util.js", () => ({
      loadFauxqs: async () => {
        await gate;
        return {
          buildApp: () => ({
            listen: () => Promise.resolve("http://127.0.0.1:45123"),
            server: { unref: vi.fn() },
            inject: () => Promise.resolve({ statusCode: 200, body: "" }),
            close: closeSpy,
          }),
        };
      },
    }));

    const { createTestingS3Server: createIsolated } =
      await import("./create-testing-s3-server.util.js");
    const server = createIsolated("testing");

    const pendingEndpoint = server.resolveEndpoint();
    const closing = server.close();
    releaseBoot?.();

    await closing;
    await expect(pendingEndpoint).rejects.toThrow(
      "Testing S3 server has been closed.",
    );
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });

  it("handles close() cleanly while an in-flight startup rejects", async () => {
    let rejectBoot: ((reason: Error) => void) | undefined;
    const gate = new Promise<never>((_, reject) => {
      rejectBoot = reject;
    });

    vi.resetModules();
    vi.doMock("./load-fauxqs.util.js", () => ({
      loadFauxqs: () => gate,
    }));

    const { createTestingS3Server: createIsolated } =
      await import("./create-testing-s3-server.util.js");
    const server = createIsolated("testing");

    const pendingEndpoint = server.resolveEndpoint();
    const closing = server.close();
    rejectBoot?.(new Error("boot failure"));

    await expect(closing).resolves.toBeUndefined();
    await expect(pendingEndpoint).rejects.toThrow("boot failure");
  });
});
