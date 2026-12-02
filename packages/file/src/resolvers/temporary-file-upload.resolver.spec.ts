import { BadRequestException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { Mock } from "vitest";

import { MAX_TEMPORARY_FILE_UPLOAD_BATCH_SIZE } from "../file-upload-limits.constants.js";
import { FileStorageService } from "../services/file-storage.service.js";
import { TemporaryFileUploadResolver } from "./temporary-file-upload.resolver.js";

describe("TemporaryFileUploadResolver", () => {
  it("delegates temporary file upload URL creation to FileStorageService and enforces batch limit", async () => {
    const itemResult = {
      url: "https://s3.local/uploads",
      resourceUrl: "https://s3.local/uploads/tmp/file.png?X-Amz-Signature=1",
      fields: [{ name: "key", value: "tmp/file.png" }],
    };
    const createTemporaryFileUploadUrl = vi.fn().mockResolvedValue(itemResult);
    const resolver = await createResolver(createTemporaryFileUploadUrl);
    const input = [
      {
        fileSize: 123,
        mimeType: "image/png",
        name: "file.png",
      },
    ];

    await expect(resolver.createTemporaryFileUploads(input)).resolves.toEqual([
      itemResult,
    ]);
    expect(createTemporaryFileUploadUrl).toHaveBeenCalledWith(input[0]);

    const tooMany = Array.from(
      { length: MAX_TEMPORARY_FILE_UPLOAD_BATCH_SIZE + 1 },
      () => input[0],
    );
    await expect(
      resolver.createTemporaryFileUploads(tooMany),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(createTemporaryFileUploadUrl).toHaveBeenCalledTimes(1);
  });
});

/**
 * Returns test resolver and its mocked dependencies.
 * @param createTemporaryFileUploadUrl - Mock implementation of FileStorageService.createTemporaryFileUploadUrl.
 * @returns Test resolver instance.
 */
async function createResolver(createTemporaryFileUploadUrl: Mock) {
  const moduleRef = await Test.createTestingModule({
    providers: [
      TemporaryFileUploadResolver,
      {
        provide: FileStorageService,
        useValue: { createTemporaryFileUploadUrl },
      },
    ],
  }).compile();

  return moduleRef.get(TemporaryFileUploadResolver);
}
