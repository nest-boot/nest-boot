import { extname } from "node:path";

import { GetObjectCommand, type S3Client } from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { BadRequestException } from "@nestjs/common";
import { v7 as uuidv7 } from "uuid";

import type { TemporaryFileUpload } from "../dtos/temporary-file-upload.object.js";
import {
  STORAGE_TOKEN_META_KEY,
  TEMPORARY_DIRECTORY,
} from "../file.constants.js";
import type { TemporaryFileUploadInput } from "../inputs/temporary-file-upload.input.js";
import type { CompiledUploadLimit } from "../interfaces/compiled-upload-limit.interface.js";
import { ensureTrailingSlash } from "./ensure-trailing-slash.util.js";
import { getFilePreviewHeaders } from "./get-file-preview-headers.util.js";
import { hashTemporaryResourceQuery } from "./hash-temporary-resource-query.util.js";
import { normalizeMimeType } from "./normalize-mime-type.util.js";
import { resolveObjectKey } from "./resolve-object-key.util.js";
import { resolveUploadSourceLimit } from "./resolve-upload-source-limit.util.js";

const STORAGE_TOKEN_META_HEADER = `x-amz-meta-${STORAGE_TOKEN_META_KEY}`;

interface CreatePresignedTemporaryUploadParams {
  bucket: string;
  client: S3Client;
  clientBucket: string;
  endpointUrl: string | undefined;
  expiresIn: number;
  file: TemporaryFileUploadInput;
  rootPath: string;
  uploadLimits: readonly CompiledUploadLimit[];
}

/**
 * Creates a presigned POST upload target in `tmp/` together with its temporary readable `resourceUrl`.
 * @param params - Storage client configuration, upload limits, expiry, and requested file metadata.
 * @returns Presigned POST URL, temporary `resourceUrl`, and ordered form fields.
 */
export async function createPresignedTemporaryUpload(
  params: CreatePresignedTemporaryUploadParams,
): Promise<TemporaryFileUpload> {
  const {
    bucket,
    client,
    clientBucket,
    endpointUrl,
    expiresIn,
    file,
    rootPath,
    uploadLimits,
  } = params;
  if (
    typeof file !== "object" ||
    file === null ||
    typeof file.name !== "string" ||
    !file.name.trim() ||
    typeof file.mimeType !== "string" ||
    !file.mimeType.trim() ||
    typeof file.fileSize !== "number" ||
    !Number.isSafeInteger(file.fileSize) ||
    file.fileSize < 1
  ) {
    throw new BadRequestException("Invalid temporary file upload request");
  }

  const extension = extname(file.name);
  if (extension.includes("/") || extension.includes("\\")) {
    throw new BadRequestException("Invalid temporary file upload request");
  }

  const normalizedMimeType = normalizeMimeType(file.mimeType);
  const maxFileSize = resolveUploadSourceLimit(
    uploadLimits,
    normalizedMimeType,
    "The uploaded file does not meet the requirements",
  );
  if (file.fileSize > maxFileSize) {
    throw new BadRequestException(
      "The uploaded file does not meet the requirements",
    );
  }

  const preview = getFilePreviewHeaders(normalizedMimeType);
  const key = `${TEMPORARY_DIRECTORY}/${uuidv7()}${extension}`;
  const objectKey = resolveObjectKey(rootPath, key);
  const resourceUrl = await getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: clientBucket,
      Key: objectKey,
      ResponseCacheControl: "no-store",
      ...preview,
    }),
    { expiresIn },
  );
  const promotionToken = hashTemporaryResourceQuery(
    new URL(resourceUrl).search,
  );
  const presigned = await createPresignedPost(client, {
    Bucket: bucket,
    Key: objectKey,
    Expires: expiresIn,
    Conditions: [
      ["eq", "$bucket", bucket],
      ["eq", "$key", objectKey],
      ["content-length-range", 1, maxFileSize],
      ["eq", "$Cache-Control", "no-store"],
      ["eq", "$Content-Disposition", preview.ResponseContentDisposition],
      ["eq", "$Content-Type", preview.ResponseContentType],
      ["eq", "$success_action_status", "201"],
      ["eq", `$${STORAGE_TOKEN_META_HEADER}`, promotionToken],
    ],
    Fields: {
      "Cache-Control": "no-store",
      "Content-Disposition": preview.ResponseContentDisposition,
      "Content-Type": preview.ResponseContentType,
      success_action_status: "201",
      [STORAGE_TOKEN_META_HEADER]: promotionToken,
    },
  });

  return {
    url:
      client.config.bucketEndpoint && endpointUrl
        ? ensureTrailingSlash(endpointUrl)
        : presigned.url,
    resourceUrl,
    fields: [
      { name: "key", value: presigned.fields.key },
      ...Object.entries(presigned.fields)
        .filter(([name]) => name !== "key")
        .map(([name, value]) => ({ name, value })),
    ],
  };
}
