import { Args, Mutation, Resolver } from "@nest-boot/graphql";
import { BadRequestException } from "@nestjs/common";

import { TemporaryFileUpload } from "../dtos/temporary-file-upload.object.js";
import { TemporaryFileUploadInput } from "../inputs/temporary-file-upload.input.js";
import { StorageService } from "../services/storage.service.js";
import { MAX_TEMPORARY_FILE_UPLOAD_BATCH_SIZE } from "../storage-upload-limits.constants.js";

/** GraphQL resolver for creating temporary file upload URLs. */
@Resolver(() => TemporaryFileUpload)
export class TemporaryFileUploadResolver {
  /**
   * Creates a TemporaryFileUploadResolver instance.
   * @param storageService - Globally registered storage service.
   */
  constructor(private readonly storageService: StorageService) {}

  /**
   * Creates presigned POST targets in `tmp/` for the requested files.
   * @param input - File metadata entries to validate and stage.
   * @returns Presigned temporary upload keys, URLs, and form fields.
   */
  @Mutation(() => [TemporaryFileUpload])
  async createTemporaryFileUploads(
    @Args({ type: () => [TemporaryFileUploadInput], name: "input" })
    input: TemporaryFileUploadInput[],
  ): Promise<TemporaryFileUpload[]> {
    if (input.length > MAX_TEMPORARY_FILE_UPLOAD_BATCH_SIZE) {
      throw new BadRequestException(
        `Cannot create more than ${String(MAX_TEMPORARY_FILE_UPLOAD_BATCH_SIZE)} temporary file upload URLs per request`,
      );
    }

    return await Promise.all(
      input.map((file) =>
        this.storageService.createTemporaryFileUploadUrl(file),
      ),
    );
  }
}
