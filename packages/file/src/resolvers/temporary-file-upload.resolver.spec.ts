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
    const moduleRef = await createTestingModule(createTemporaryFileUploadUrl);
    try {
      await moduleRef.init();
      const resolver = moduleRef.get(TemporaryFileUploadResolver);
      const input = [
        {
          fileSize: 123,
          mimeType: "image/png",
          name: "file.png",
        },
      ];

      await expect(resolver.createTemporaryFileUploads(input)).resolves.toEqual(
        [itemResult],
      );
      expect(createTemporaryFileUploadUrl).toHaveBeenCalledWith(input[0]);

      const tooMany = Array.from(
        { length: MAX_TEMPORARY_FILE_UPLOAD_BATCH_SIZE + 1 },
        () => input[0],
      );
      await expect(
        resolver.createTemporaryFileUploads(tooMany),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(createTemporaryFileUploadUrl).toHaveBeenCalledTimes(1);
    } finally {
      await moduleRef.close();
    }
  });
});

/**
 * Compiles a test module for {@link TemporaryFileUploadResolver}.
 * @param createTemporaryFileUploadUrl - Mock implementation of FileStorageService.createTemporaryFileUploadUrl.
 * @returns Compiled testing module.
 */
async function createTestingModule(createTemporaryFileUploadUrl: Mock) {
  return await Test.createTestingModule({
    providers: [
      TemporaryFileUploadResolver,
      {
        provide: FileStorageService,
        useValue: { createTemporaryFileUploadUrl },
      },
    ],
  }).compile();
}
