import { Args, Mutation, Resolver } from "@nest-boot/graphql";
import { BadRequestException } from "@nestjs/common";

import { TemporaryFileUpload } from "../dtos/temporary-file-upload.object.js";
import { MAX_TEMPORARY_FILE_UPLOAD_BATCH_SIZE } from "../file-upload-limits.constants.js";
import { TemporaryFileUploadInput } from "../inputs/temporary-file-upload.input.js";
import { FileStorageService } from "../services/file-storage.service.js";

/** GraphQL resolver for creating temporary file upload URLs. */
@Resolver(() => TemporaryFileUpload)
export class TemporaryFileUploadResolver {
  /**
   * Creates a TemporaryFileUploadResolver instance.
   * @param fileStorageService - Globally registered storage service.
   */
  constructor(private readonly fileStorageService: FileStorageService) {}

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
        this.fileStorageService.createTemporaryFileUploadUrl(file),
      ),
    );
  }
}
