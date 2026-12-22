import { Args, Mutation, Resolver } from "@nest-boot/graphql";
import { BadRequestException } from "@nestjs/common";

import { TemporaryFileUpload } from "../dtos/temporary-file-upload.object.js";
import { MAX_TEMPORARY_FILE_UPLOAD_BATCH_SIZE } from "../file-upload-limits.constants.js";
import { TemporaryFileUploadCreateInput } from "../inputs/temporary-file-upload-create.input.js";
import { FileStorageService } from "../services/file-storage.service.js";

/** GraphQL resolver for creating temporary file upload URLs. */
@Resolver(() => TemporaryFileUpload)
export class TemporaryFileUploadResolver {
  /**
   * Creates a TemporaryFileUploadResolver instance.
   * @param fileStorageService - S3 storage for temporary uploads.
   */
  constructor(private readonly fileStorageService: FileStorageService) {}

  /**
   * Creates presigned POST targets in `tmp/` for the requested files.
   * @param input - File metadata entries to validate and stage.
   * @returns Presigned temporary upload keys, URLs, and form fields.
   */
  @Mutation(() => [TemporaryFileUpload], {
    description:
      "Creates presigned multipart `POST` upload targets in temporary storage for a batch of files.",
  })
  async temporaryFileUploadCreate(
    @Args({
      type: () => [TemporaryFileUploadCreateInput],
      name: "input",
      description:
        "File metadata entries (name, byte size, and MIME type) to stage for temporary upload.",
    })
    input: TemporaryFileUploadCreateInput[],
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
