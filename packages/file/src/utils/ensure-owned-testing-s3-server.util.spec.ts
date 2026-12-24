import { OWNED_TESTING_S3_SERVER } from "../file.constants.js";
import { ensureOwnedTestingS3Server } from "./ensure-owned-testing-s3-server.util.js";

describe("ensureOwnedTestingS3Server", () => {
  it("ignores primitives, null, unowned objects, and invalid server handles", async () => {
    await expect(
      ensureOwnedTestingS3Server(undefined),
    ).resolves.toBeUndefined();
    await expect(ensureOwnedTestingS3Server(null)).resolves.toBeUndefined();
    await expect(
      ensureOwnedTestingS3Server("not-an-object"),
    ).resolves.toBeUndefined();
    await expect(ensureOwnedTestingS3Server({})).resolves.toBeUndefined();
    await expect(
      ensureOwnedTestingS3Server({ [OWNED_TESTING_S3_SERVER]: {} }),
    ).resolves.toBeUndefined();
  });

  it("invokes resolveEndpoint() on the attached testing S3 server controller", async () => {
    const resolveEndpoint = vi.fn(() =>
      Promise.resolve({
        hostname: "127.0.0.1",
        path: "/",
        port: 4566,
        protocol: "http:",
      }),
    );
    const target = {};
    Object.defineProperty(target, OWNED_TESTING_S3_SERVER, {
      value: { close: vi.fn(), resolveEndpoint },
      enumerable: false,
      configurable: true,
    });

    await ensureOwnedTestingS3Server(target);
    expect(resolveEndpoint).toHaveBeenCalledTimes(1);
  });
});
