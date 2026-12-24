import { OWNED_TESTING_S3_SERVER } from "../file.constants.js";
import { closeOwnedTestingS3Server } from "./close-owned-testing-s3-server.util.js";

describe("closeOwnedTestingS3Server", () => {
  it("ignores primitives, null, unowned objects, and invalid server handles", async () => {
    await expect(closeOwnedTestingS3Server(undefined)).resolves.toBeUndefined();
    await expect(closeOwnedTestingS3Server(null)).resolves.toBeUndefined();
    await expect(
      closeOwnedTestingS3Server("not-an-object"),
    ).resolves.toBeUndefined();
    await expect(closeOwnedTestingS3Server({})).resolves.toBeUndefined();
    await expect(
      closeOwnedTestingS3Server({ [OWNED_TESTING_S3_SERVER]: {} }),
    ).resolves.toBeUndefined();
  });

  it("invokes close() on the attached testing S3 server controller", async () => {
    const close = vi.fn(() => Promise.resolve());
    const target = {};
    Object.defineProperty(target, OWNED_TESTING_S3_SERVER, {
      value: { close, resolveEndpoint: vi.fn() },
      enumerable: false,
      configurable: true,
    });

    await closeOwnedTestingS3Server(target);
    expect(close).toHaveBeenCalledTimes(1);
  });
});
