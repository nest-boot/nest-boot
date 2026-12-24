import { createConfigStub } from "../../../config/test/fixtures/create-config-stub.mjs";
import { resolveFileOptions } from "../utils/resolve-file-options.util.js";
import { FileStorageClientService } from "./file-storage-client.service.js";

it("requires a bucket when neither module options nor S3_BUCKET provide one", async () => {
  const options = await resolveFileOptions(undefined, createConfigStub());
  expect(() => new FileStorageClientService(options)).toThrow(
    "Storage bucket is required",
  );
});

it("reuses and destroys the client once when both endpoints match", () => {
  const storage = new FileStorageClientService({
    s3: {
      bucket: "registered-bucket",
      bucketEndpoint: true,
      endpointUrl: "https://registered-bucket.s3.public.example.com",
      region: "us-east-1",
    },
  });
  const destroy = vi.spyOn(storage.client, "destroy");
  expect(storage.internalClient).toBe(storage.client);
  expect(storage.internalClient.config.bucketEndpoint).toBe(true);
  storage.onApplicationShutdown();
  expect(destroy).toHaveBeenCalledOnce();
});

it("requires both S3 credential values", async () => {
  const options = await resolveFileOptions(
    { s3: { bucket: "files", accessKeyId: "access-key" } },
    createConfigStub(),
  );
  expect(() => new FileStorageClientService(options)).toThrow(
    "Storage credentials require both accessKeyId and secretAccessKey",
  );
});
